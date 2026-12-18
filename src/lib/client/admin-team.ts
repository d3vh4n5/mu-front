/** Sección Equipo (solo el Dueño): roles con permisos a elección y personas. */
type Overview = {
  permissions: { key: string; section: string; label: string; requires: string | null }[];
  roles: { id: number; name: string; isOwner: boolean; members: number; permissions: string[] }[];
  members: { username: string; roleId: number; roleName: string; isOwner: boolean; addedBy: string; addedAt: string }[];
};

type Deps = {
  api: <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
  esc: (value: unknown) => string;
  setFlash: (text: string, type?: 'success' | 'error' | '') => void;
  askConfirm: (
    opts: { title: string; message: string; reasonRequired: boolean; confirmLabel: string; danger?: boolean; hideReason?: boolean },
    run: (reason: string) => Promise<void>,
  ) => void;
  formatDate: (value: string | null) => string;
};

export function mountTeam(root: HTMLElement, { api, esc, setFlash, askConfirm, formatDate }: Deps) {
  let data: Overview | null = null;
  /** null = cerrado, 0 = rol nuevo. */
  let editing: number | null = null;

  async function load() {
    try {
      data = await api<Overview>('team');
      render();
    } catch (error) {
      root.innerHTML = `<p class="error">${esc((error as Error).message)}</p>`;
    }
  }

  const roleOptions = (selected?: number) =>
    data!.roles.map((r) => `<option value="${r.id}" ${r.id === selected ? 'selected' : ''}>${esc(r.name)}</option>`).join('');

  function roleForm() {
    const role = data!.roles.find((r) => r.id === editing);
    const sections = [...new Set(data!.permissions.map((p) => p.section))];
    return `<form class="detail" data-role-form novalidate>
      <h3>${role ? `Editar ${esc(role.name)}` : 'Nuevo rol'}</h3>
      <label>Nombre del rol <input name="name" maxlength="40" value="${esc(role?.name ?? '')}" placeholder="Ej.: Tesorero" autocomplete="off" required></label>
      <div class="role-grid">${sections.map((section) => `<fieldset><legend>${esc(section)}</legend>
        ${data!.permissions.filter((p) => p.section === section).map((p) => `<label class="role-check">
          <input type="checkbox" name="permission" value="${esc(p.key)}" data-requires="${esc(p.requires ?? '')}" ${role?.permissions.includes(p.key) ? 'checked' : ''}>
          <span>${esc(p.label)}</span></label>`).join('')}</fieldset>`).join('')}</div>
      <p class="error" data-role-error role="alert"></p>
      <div class="row-actions"><button type="button" class="btn btn-ghost" data-team-act="cancel">Cancelar</button>
        <button type="submit" class="btn">Guardar rol</button></div></form>`;
  }

  function render() {
    if (!data) return;
    root.innerHTML = `
      <div class="panel-title"><h2>Personas</h2></div>
      <form class="vip-toolbar" data-member-form>
        <input name="username" maxlength="10" placeholder="Cuenta del juego..." aria-label="Cuenta" autocomplete="off" spellcheck="false" required>
        <select name="roleId" aria-label="Rol">${roleOptions(data.roles.find((r) => !r.isOwner)?.id)}</select>
        <button type="submit" class="btn adm-small">Agregar al equipo</button>
      </form>
      <p class="muted stats-note">Si la cuenta tiene la sesión abierta, tiene que volver a ingresar para ver el link Admin. El rol vale solo para la web: no da poderes dentro del juego.</p>
      <div class="table-scroll"><table class="adm-table">
        <thead><tr><th>Cuenta</th><th>Rol</th><th>Agregada por</th><th>Desde</th><th></th></tr></thead>
        <tbody>${data.members.map((m) => `<tr data-member="${esc(m.username)}"><td><strong>${esc(m.username)}</strong></td>
          <td><select data-member-role data-current="${m.roleId}" aria-label="Rol de ${esc(m.username)}">${roleOptions(m.roleId)}</select></td>
          <td>${esc(m.addedBy)}</td><td>${esc(formatDate(m.addedAt))}</td>
          <td><button type="button" class="btn btn-danger adm-small" data-team-act="remove-member">Quitar acceso</button></td></tr>`).join('')}</tbody>
      </table></div>
      <div class="panel-title team-roles-title"><h2>Roles</h2><button type="button" class="btn" data-team-act="new-role">+ Nuevo rol</button></div>
      ${editing === null ? '' : roleForm()}
      <div class="table-scroll"><table class="adm-table">
        <thead><tr><th>Rol</th><th>Personas</th><th>Permisos</th><th></th></tr></thead>
        <tbody>${data.roles.map((r) => `<tr data-role="${r.id}"><td><strong>${esc(r.name)}</strong></td><td>${r.members}</td>
          <td class="wrap">${r.isOwner ? 'Todo, incluso devolver pagos y manejar el equipo. No se puede cambiar.' : esc(data!.permissions
            .filter((p) => r.permissions.includes(p.key)).map((p) => p.label).join(' · '))}</td>
          <td><div class="row-actions">${r.isOwner ? '' : `<button type="button" class="btn btn-ghost adm-small" data-team-act="edit-role">Editar</button>
            <button type="button" class="btn btn-danger adm-small" data-team-act="delete-role" ${r.members ? 'disabled title="Tiene personas: primero cambiales el rol"' : ''}>Borrar</button>`}</div></td></tr>`).join('')}</tbody>
      </table></div>`;
  }

  async function act(path: string, method: string, body?: unknown) {
    const result = await api<{ message: string }>(path, { method, body });
    setFlash(result.message, 'success');
    await load();
  }

  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-team-act]');
    if (!button || !data) return;
    const roleId = Number(button.closest<HTMLElement>('[data-role]')?.dataset.role);
    const username = button.closest<HTMLElement>('[data-member]')?.dataset.member ?? '';
    switch (button.dataset.teamAct) {
      case 'new-role':
      case 'edit-role':
        editing = button.dataset.teamAct === 'new-role' ? 0 : roleId;
        render();
        root.querySelector('[data-role-form]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      case 'cancel':
        editing = null;
        render();
        break;
      case 'delete-role':
        askConfirm(
          { title: 'Borrar rol', message: `Se borra el rol "${data.roles.find((r) => r.id === roleId)?.name}".`, reasonRequired: false, hideReason: true, confirmLabel: 'Borrar', danger: true },
          async () => {
            await act(`roles/${roleId}`, 'DELETE');
            if (editing === roleId) editing = null;
          },
        );
        break;
      case 'remove-member':
        askConfirm(
          { title: 'Quitar acceso', message: `${username} deja de poder entrar al panel en el momento.`, reasonRequired: false, hideReason: true, confirmLabel: 'Quitar acceso', danger: true },
          () => act(`team/${encodeURIComponent(username)}`, 'DELETE'),
        );
        break;
    }
  });

  root.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target instanceof HTMLInputElement && target.name === 'permission') {
      const all = [...root.querySelectorAll<HTMLInputElement>('[name="permission"]')];
      // Una acción necesita su permiso de ver, y sin ver no hay acciones
      if (target.checked) all.filter((b) => b.value === target.dataset.requires).forEach((b) => (b.checked = true));
      else all.filter((b) => b.dataset.requires === target.value).forEach((b) => (b.checked = false));
      return;
    }
    if (!target.matches('[data-member-role]')) return;
    const select = target as HTMLSelectElement;
    const username = select.closest<HTMLElement>('[data-member]')!.dataset.member!;
    const roleId = Number(select.value);
    const name = select.selectedOptions[0].textContent;
    // Hasta confirmar se sigue viendo el rol actual
    select.value = select.dataset.current!;
    askConfirm(
      { title: 'Cambiar rol', message: `${username} pasa a ser ${name}. Se aplica en el momento.`, reasonRequired: false, hideReason: true, confirmLabel: 'Cambiar rol' },
      () => act('team', 'POST', { username, roleId }),
    );
  });

  root.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const values = new FormData(form);
    submit.disabled = true;
    try {
      if (form.matches('[data-member-form]')) {
        await act('team', 'POST', { username: String(values.get('username')).trim(), roleId: Number(values.get('roleId')) });
      } else {
        const body = { name: String(values.get('name')).trim(), permissions: values.getAll('permission').map(String) };
        const id = editing;
        const result = await api<{ message: string }>(id ? `roles/${id}` : 'roles', { method: id ? 'PUT' : 'POST', body });
        editing = null;
        setFlash(result.message, 'success');
        await load();
      }
    } catch (error) {
      const message = (error as Error).message;
      const box = form.querySelector('[data-role-error]');
      if (box) box.textContent = message;
      else setFlash(message, 'error');
      submit.disabled = false;
    }
  });

  return { load };
}
