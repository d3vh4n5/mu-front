/** Helpers del captcha Turnstile en los formularios (ver components/Captcha.astro). */

type TurnstileApi = { reset: (widget?: string | HTMLElement) => void };

export const CAPTCHA_PENDING =
  'Estamos verificando que no seas un robot. Esperá unos segundos y volvé a intentarlo.';

/**
 * Token del captcha del formulario.
 * enabled=false: el form no tiene captcha (no hay site key) y no hace falta token.
 */
export function readCaptcha(form: HTMLFormElement): { enabled: boolean; token: string } {
  if (!form.querySelector('.cf-turnstile')) return { enabled: false, token: '' };
  const input = form.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]');
  return { enabled: true, token: input?.value ?? '' };
}

/** Los tokens son de un solo uso: pedir uno nuevo después de cada envío. */
export function resetCaptcha(form: HTMLFormElement): void {
  const widget = form.querySelector<HTMLElement>('.cf-turnstile');
  const turnstile = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
  if (widget && turnstile) turnstile.reset(widget);
}
