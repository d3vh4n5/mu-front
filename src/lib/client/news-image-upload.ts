/**
 * Imágenes de noticias desde el admin: decide si hay que achicarlas, las
 * prepara en el navegador (canvas) y las sube a la API (base64 en JSON, como
 * los adjuntos de tickets: el proxy de Vercel corta pedidos de más de 4,5 MB).
 */

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_WIDTH = 1600;
const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export type ResizePlan =
  | { action: 'keep' }
  | { action: 'resize'; width: number; height: number; type: 'image/jpeg' | 'image/webp' }
  | { action: 'reject'; message: string };

export function planImage(info: {
  type: string;
  size: number;
  width: number;
  height: number;
  hasAlpha: boolean;
}): ResizePlan {
  if (!TYPES.includes(info.type)) {
    return { action: 'reject', message: 'Solo se aceptan imágenes PNG, JPG, GIF o WEBP' };
  }
  // GIF: achicarlo le sacaría la animación
  if (info.type === 'image/gif') {
    return info.size > MAX_BYTES ? { action: 'reject', message: 'El GIF pesa más de 2 MB' } : { action: 'keep' };
  }
  if (info.size <= MAX_BYTES && info.width <= MAX_WIDTH) return { action: 'keep' };
  const width = Math.min(info.width, MAX_WIDTH);
  return {
    action: 'resize',
    width,
    height: Math.round((info.height * width) / info.width),
    type: info.hasAlpha ? 'image/webp' : 'image/jpeg',
  };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`No se pudo leer "${file.name}" como imagen`)); };
    img.src = url;
  });
}

/** true si algún píxel no es opaco (solo tiene sentido en PNG/WEBP). */
function hasTransparency(img: HTMLImageElement): boolean {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.readAsDataURL(blob);
  });
}

export async function prepareImage(file: File): Promise<{ name: string; type: string; data: string }> {
  const early = planImage({ type: file.type, size: file.size, width: 0, height: 0, hasAlpha: false });
  if (early.action === 'reject') throw new Error(early.message);

  const img = await loadImage(file);
  const alpha = file.type === 'image/png' || file.type === 'image/webp' ? hasTransparency(img) : false;
  const plan = planImage({ type: file.type, size: file.size, width: img.naturalWidth, height: img.naturalHeight, hasAlpha: alpha });
  if (plan.action === 'reject') throw new Error(plan.message);
  if (plan.action === 'keep') return { name: file.name, type: file.type, data: await toBase64(file) };

  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  canvas.getContext('2d')!.drawImage(img, 0, 0, plan.width, plan.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, plan.type, 0.85));
  if (!blob) throw new Error('No se pudo achicar la imagen');
  if (blob.size > MAX_BYTES) throw new Error('La imagen sigue pesando más de 2 MB después de achicarla');
  const ext = plan.type === 'image/webp' ? 'webp' : 'jpg';
  return { name: file.name.replace(/\.[^.]*$/, '') + `.${ext}`, type: plan.type, data: await toBase64(blob) };
}

/** Sube la imagen y devuelve su URL (/news-images/<archivo>). */
export async function uploadNewsImage(file: File): Promise<string> {
  const body = await prepareImage(file);
  const response = await fetch('/api/admin/news/images', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    throw new Error(result.message || 'No tenés permisos para esta acción');
  }
  if (!response.ok) {
    const message = Array.isArray(result.message) ? result.message.join('. ') : result.message;
    throw new Error(message || 'No se pudo subir la imagen');
  }
  return result.url as string;
}
