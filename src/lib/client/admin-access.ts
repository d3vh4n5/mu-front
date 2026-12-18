/**
 * Qué se muestra del panel según el rol. Es solo para no ofrecer lo que no se
 * puede usar: el permiso real lo controla la API en cada pedido.
 */
export type AdminMe = { username: string; roleName: string; isOwner: boolean; permissions: string[] };

/** Permiso que pide cada sección (data-tab). 'owner' = solo el Dueño. */
export const TAB_PERMISSION: Record<string, string> = {
  search: 'search.view',
  tickets: 'tickets.view',
  notices: 'notices.view',
  online: 'online.view',
  stats: 'stats.view',
  web: 'web.view',
  audit: 'audit.view',
  gm: 'gm.view',
  vip: 'vip.view',
  payments: 'payments.view',
  benefits: 'benefits.view',
  play: 'play.view',
  news: 'news.view',
  updates: 'updates.view',
  team: 'owner',
};

/** Controles que se ocultan si falta el permiso. */
const CONTROLS: Record<string, string[]> = {
  'accounts.ban': ['[data-act="account-ban"]', '[data-act="account-unban"]'],
  'accounts.verify': ['[data-act="account-verify-email"]'],
  'characters.ban': ['[data-act="character-ban"]', '[data-act="character-unban"]'],
  'characters.edit': ['[data-act="character-edit"]', '#zenForm [type="submit"]'],
  'characters.gm': ['[data-act="character-gm"]', '[data-act="character-ungm"]'],
  'tickets.reply': ['[data-ticket-form]', '[data-ticket-act="reopen"]', '[data-ticket-act="close"]'],
  'notices.manage': ['[data-notice-form]', '[data-notice-delete]'],
  'vip.manage': ['[data-vip-form]', '[data-vip-act]', '#vipAssignForm'],
  'payments.manage': [
    '[data-pay-act="recheck"]', '[data-pay-act="deliver"]', '[data-pay-act="revoke"]', '[data-pay-act="resend-mail"]',
  ],
  'payments.refund': ['[data-pay-act="refund"]', '#refundBulkOpen', '#refundBulk'],
  'benefits.manage': ['#newPromo', '[data-promo-act]', '#bnfDefaultSave'],
  'play.manage': ['#playAddForm', '[data-play-remove]'],
  'news.manage': ['#newNews', '[data-news-act="edit"]', '[data-news-act="delete"]'],
};

export function canDo(me: AdminMe, permission: string): boolean {
  if (me.isOwner) return true;
  return permission !== 'owner' && me.permissions.includes(permission);
}

/** CSS que oculta lo que falta. Sirve también para lo que se dibuja después. */
export function accessCss(me: AdminMe): string {
  const hidden = [
    ...Object.entries(TAB_PERMISSION)
      .filter(([, permission]) => !canDo(me, permission))
      .map(([tab]) => `.tab[data-tab="${tab}"]`),
    ...Object.entries(CONTROLS)
      .filter(([permission]) => !canDo(me, permission))
      .flatMap(([, selectors]) => selectors),
  ];
  const rules = hidden.length ? [`${hidden.join(',')}{display:none!important}`] : [];
  // El nombre de la cuenta se sigue leyendo, pero no abre la ficha
  if (!canDo(me, 'search.view')) rules.push('[data-open-account]{pointer-events:none;text-decoration:none}');
  return rules.join('\n');
}

export function applyAccess(me: AdminMe) {
  const style = document.createElement('style');
  style.textContent = accessCss(me);
  document.head.append(style);
  document.querySelectorAll<HTMLElement>('.adm-group').forEach((group) => {
    const tabs = [...group.querySelectorAll<HTMLElement>('.tab')];
    group.toggleAttribute('hidden', !tabs.some((t) => canDo(me, TAB_PERMISSION[t.dataset.tab ?? ''] ?? 'owner')));
  });
}
