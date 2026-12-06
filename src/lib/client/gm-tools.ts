/**
 * Herramientas GM del panel /admin: arma comandos del juego a partir de los
 * datos del servidor (src/data/server-catalog.json, generado desde
 * mu-server-config con scripts/build-server-catalog.mjs).
 *
 * La forma de cada comando sale de CommandManager.cpp del GameServer
 * (SSeMU 0.99B 2.1.7): qué argumentos lee y en qué orden.
 */
import catalogJson from '../../data/server-catalog.json';

export type CatalogItem = {
  section: number;
  index: number;
  name: string;
  slot: number | null;
  skill: boolean;
  size: [number, number];
  hasOption: boolean;
  drops: boolean;
  reqLevel: number | null;
  classes: Record<'DW' | 'DK' | 'FE' | 'MG' | 'DL', number> | null;
};
type ItemOptionRow = {
  index: number;
  option: number;
  value: number;
  min: [number, number];
  max: [number, number];
  skill: number | null;
  luck: number | null;
  additional: number | null;
  excellent: number | null;
};
type SetTier = { option: number; name: string } | null;
type SetRow = { section: number; index: number; statType: number; tiers: [SetTier, SetTier] };
export type CommandRow = {
  index: number;
  enabled: [boolean, boolean, boolean, boolean];
  syntax: string;
  delay: number;
  gmLevel: number | null;
  minLevel: number | null;
  maxLevel: number | null;
  minReset: number | null;
  maxReset: number | null;
  money: [number, number, number, number];
};
type Catalog = {
  generatedAt: string;
  items: CatalogItem[];
  itemOptions: ItemOptionRow[];
  sets: SetRow[];
  itemLevels: { section: number; index: number; level: number; name: string }[];
  maps: { number: number; name: string }[];
  moves: { name: string; money: number; minLevel: number | null; map: number | null; x: number | null; y: number | null }[];
  monsters: { index: number; npc: boolean; name: string; level: number }[];
  commands: CommandRow[];
};

export const catalog = catalogJson as unknown as Catalog;

/** Nombres de secciones (grupos de Item.txt). */
export const SECTION_NAMES: Record<number, string> = {
  0: 'Espadas', 1: 'Hachas', 2: 'Mazas y cetros', 3: 'Lanzas', 4: 'Arcos y ballestas', 5: 'Staffs',
  6: 'Escudos', 7: 'Cascos', 8: 'Armaduras', 9: 'Pantalones', 10: 'Guantes', 11: 'Botas',
  12: 'Alas, orbes y jewels', 13: 'Mascotas, anillos y pendientes', 14: 'Pociones y varios', 15: 'Pergaminos',
};

export const CLASS_LABELS: Record<string, string> = { DW: 'DW', DK: 'DK', FE: 'Elfa', MG: 'MG', DL: 'DL' };

/**
 * Textos de cada opción (ItemOption.h del GameServer). {v} es el valor de la
 * fila de ItemOption.txt; en la opción adicional es por cada nivel (+1..+7).
 */
const OPTION_TEXT: Record<number, string> = {
  80: 'Daño adicional +{v}',
  81: 'Daño mágico adicional +{v}',
  82: 'Tasa de defensa adicional +{v}',
  83: 'Defensa adicional +{v}',
  84: 'Suerte: +{v}% de tasa de daño crítico',
  85: 'Recuperación de vida +{v}%',
  86: 'Zen obtenido +{v}%',
  87: 'Tasa de éxito de defensa +{v}%',
  88: 'Refleja {v}% del daño',
  89: 'Reduce el daño {v}%',
  90: 'Maná máximo +{v}%',
  91: 'Vida máxima +{v}%',
  92: 'Tasa de daño excelente +{v}%',
  93: 'Daño +nivel/{v}',
  94: 'Daño +{v}%',
  95: 'Daño mágico +nivel/{v}',
  96: 'Daño mágico +{v}%',
  97: 'Velocidad de ataque +{v}',
  98: 'Vida al matar un monstruo +vida/{v}',
  99: 'Maná al matar un monstruo +maná/{v}',
  100: 'Vida máxima +{v}',
  101: 'Maná máximo +{v}',
  102: 'Ignora la defensa {v}%',
  103: 'AG máximo +{v}',
  104: 'AG +{v}%',
  105: 'Command +{v}',
  119: 'Vida +{v}',
  125: 'Daño +{v}%',
};

export function optionText(option: number, value: number): string {
  return (OPTION_TEXT[option] ?? `Opción ${option} ({v})`).replace('{v}', String(value));
}

const ref = (section: number, index: number) => section * 512 + index;
const inRange = (row: ItemOptionRow, section: number, index: number) =>
  ref(row.min[0], row.min[1]) <= ref(section, index) && ref(section, index) <= ref(row.max[0], row.max[1]);

export type ItemCapabilities = {
  skill: boolean;
  luck: ItemOptionRow | null;
  /** Opción adicional normal; `alt` es la que sale con el bit de excelente indicado (alas 2da). */
  additional: { row: ItemOptionRow; alt: ItemOptionRow | null } | null;
  excellent: { bit: number; row: ItemOptionRow }[];
  fixed: ItemOptionRow[];
  set: { statType: number; tiers: [SetTier, SetTier] } | null;
  levelNames: { level: number; name: string }[];
};

/** Qué opciones acepta un item según ItemOption.txt, SetItemType.txt e ItemLevel.txt. */
export function capabilities(item: CatalogItem): ItemCapabilities {
  const rows = catalog.itemOptions.filter((r) => inRange(r, item.section, item.index));
  const additional = rows.find((r) => r.index === 2 && r.excellent === null) ?? null;
  const altAdditional = rows.find((r) => r.index === 2 && r.excellent !== null) ?? null;
  const set = catalog.sets.find((s) => s.section === item.section && s.index === item.index);
  return {
    skill: item.skill,
    luck: rows.find((r) => r.index === 1) ?? null,
    additional: additional ? { row: additional, alt: altAdditional } : null,
    excellent: rows
      .filter((r) => r.index >= 3 && r.index <= 8 && r.excellent !== null && r.additional === null)
      .map((row) => ({ bit: row.excellent as number, row }))
      .sort((a, b) => a.bit - b.bit),
    fixed: rows.filter((r) => r.index >= 9 || (r.index === 0 && r.skill === null)),
    set: set ? { statType: set.statType, tiers: set.tiers } : null,
    levelNames: catalog.itemLevels
      .filter((l) => l.section === item.section && l.index === item.index)
      .map(({ level, name }) => ({ level, name })),
  };
}

/** Nivel máximo de item (ItemLevel.txt / ItemStack.txt: [0~13]). */
export const MAX_ITEM_LEVEL = 13;
/** MaxItemOption (GameServerInfo - Common.dat): opción adicional hasta +7 niveles. */
export const MAX_ITEM_OPTION = 7;
/** Tope que usa el panel para /make con cantidad (el servidor no limita). */
export const MAX_MAKE_COUNT = 20;

/**
 * Valor de "set" para /make: bits 0-1 = conjunto (1 o 2, OptionIndex1/2 de
 * SetItemType.txt) y bits 2-3 = bonus de stat (1 = +5, 2 = +10). Item.cpp
 * descarta cualquier otra combinación (el item sale sin ancient).
 */
export function setValue(tier: 0 | 1 | 2, bonus: 1 | 2): number {
  return tier === 0 ? 0 : tier | (bonus << 2);
}

export type MakeParams = {
  count: number;
  section: number;
  index: number;
  level: number;
  skill: boolean;
  luck: boolean;
  option: number;
  exc: number;
  set: number;
};

/**
 * /make <sección> <índice> <nivel> <skill> <suerte> <opción> <exc> <set>
 * Con cantidad, el primer número va negativo: /make -<cantidad> <sección> ...
 * (CommandManager::CommandMake). El item aparece en el inventario del GM.
 */
export function makeCommand(p: MakeParams): string {
  const args = [p.section, p.index, p.level, p.skill ? 1 : 0, p.luck ? 1 : 0, p.option, p.exc, p.set];
  return p.count > 1 ? `/make -${p.count} ${args.join(' ')}` : `/make ${args.join(' ')}`;
}

/** Descripción legible del item que arma /make. */
export function describeItem(item: CatalogItem, p: MakeParams, caps: ItemCapabilities): string[] {
  const lines: string[] = [];
  const levelName = caps.levelNames.find((l) => l.level === p.level)?.name;
  lines.push(`${levelName ?? item.name}${p.level > 0 && !levelName ? ` +${p.level}` : ''}${p.count > 1 ? ` × ${p.count}` : ''}`);
  if (p.skill && caps.skill) lines.push('Con skill');
  if (p.luck && caps.luck) lines.push(optionText(caps.luck.option, caps.luck.value));
  if (p.option > 0 && caps.additional) {
    const row = caps.additional.alt && p.exc & (caps.additional.alt.excellent ?? 0) ? caps.additional.alt : caps.additional.row;
    lines.push(`Opción adicional: ${optionText(row.option, row.value * p.option)}`);
  }
  for (const { bit, row } of caps.excellent) {
    if (p.exc & bit) lines.push(`Excelente: ${optionText(row.option, row.value)}`);
  }
  if (p.set && caps.set) {
    const tier = caps.set.tiers[(p.set & 3) - 1];
    if (tier) lines.push(`Ancient ${tier.name} (stat +${((p.set >> 2) & 3) * 5})`);
  }
  return lines;
}

// ------------------------------------------------------------- comandos

export type ArgKind = 'text' | 'number' | 'player' | 'map' | 'move' | 'monster' | 'choice';
export type CommandArg = {
  name: string;
  label: string;
  kind: ArgKind;
  help?: string;
  min?: number;
  max?: number;
  choices?: { value: string; label: string }[];
  optional?: boolean;
  /** Texto libre que puede tener espacios (va al final). */
  rest?: boolean;
};
export type CommandHelp = {
  syntax: string;
  title: string;
  description: string;
  args: CommandArg[];
  /** Avisos sacados del código del servidor. */
  notes?: string[];
  example?: string;
};

const player = (label = 'Personaje', help = 'Tiene que estar conectado.'): CommandArg => ({ name: 'name', label, kind: 'player', help });

/** Ayuda por comando, según lo que hace cada función en CommandManager.cpp. */
export const COMMAND_HELP: Record<string, CommandHelp> = {
  '/track': {
    syntax: '/track', title: 'Ir hacia un personaje',
    description: 'Te teletransporta al mapa y la posición del personaje.',
    args: [player()], example: '/track Pepe',
  },
  '/trace': {
    syntax: '/trace', title: 'Traer un personaje',
    description: 'Teletransporta al personaje a tu mapa y tu posición.',
    args: [player()], example: '/trace Pepe',
  },
  '/gmove': {
    syntax: '/gmove', title: 'Mover un personaje a un mapa',
    description: 'Teletransporta al personaje al mapa y las coordenadas que indiques. Podés ponerte a vos mismo.',
    args: [
      player(),
      { name: 'map', label: 'Mapa', kind: 'map' },
      { name: 'x', label: 'X', kind: 'number', min: 0, max: 255 },
      { name: 'y', label: 'Y', kind: 'number', min: 0, max: 255 },
    ],
    notes: ['El servidor no revisa que la coordenada sea caminable: elegí un destino de la lista o usá coordenadas conocidas.'],
  },
  '/gg': {
    syntax: '/gg', title: 'Anuncio global',
    description: 'Manda un aviso a todos los jugadores con el formato "[TuPersonaje] mensaje".',
    args: [{ name: 'msg', label: 'Mensaje', kind: 'text', rest: true }],
  },
  '/disconnect': {
    syntax: '/disconnect', title: 'Desconectar un personaje',
    description: 'Saca del juego al personaje. Útil antes de editarlo desde la web.',
    args: [player()],
  },
  '/firework': {
    syntax: '/firework', title: 'Fuegos artificiales',
    description: 'Lanza 10 fuegos artificiales alrededor tuyo.', args: [],
  },
  '/make': {
    syntax: '/make', title: 'Crear item',
    description: 'Crea un item en tu inventario. Usá el generador de items de abajo para armarlo.',
    args: [],
  },
  '/skin': {
    syntax: '/skin', title: 'Cambiar apariencia',
    description: 'Transforma al personaje en un monstruo (número de MonsterList). -1 vuelve a la apariencia normal.',
    args: [player(), { name: 'monster', label: 'Monstruo', kind: 'monster', help: '-1 = apariencia normal' }],
  },
  '/setmoney': {
    syntax: '/setmoney', title: 'Dar zen',
    description: 'SUMA zen al personaje (no lo reemplaza). Con 0 o un número negativo lo deja en 0. El tope es 2.000.000.000.',
    args: [player(), { name: 'amount', label: 'Zen a sumar', kind: 'number', min: 0, max: 2_000_000_000 }],
    notes: ['Para fijar un valor exacto, o si el personaje está desconectado, usá el editor de personajes (pestaña Buscar).'],
  },
  '/edit': {
    syntax: '/edit', title: 'Editar nivel y stats en el juego',
    description: 'SUMA lo indicado a nivel, puntos libres y stats (no reemplaza). Un número negativo devuelve ese valor al inicial de la clase (nivel 1, puntos 0, stat base). Respeta el nivel máximo (400) y el máximo de stats (32767).',
    args: [
      player(),
      { name: 'level', label: '+Nivel', kind: 'number', min: -1, max: 400 },
      { name: 'points', label: '+Puntos', kind: 'number', min: -1 },
      { name: 'str', label: '+Fuerza', kind: 'number', min: -1, max: 32767 },
      { name: 'agi', label: '+Agilidad', kind: 'number', min: -1, max: 32767 },
      { name: 'vit', label: '+Vitalidad', kind: 'number', min: -1, max: 32767 },
      { name: 'ene', label: '+Energía', kind: 'number', min: -1, max: 32767 },
      { name: 'cmd', label: '+Command', kind: 'number', min: -1, max: 32767, help: 'Solo Dark Lord' },
    ],
    notes: ['No toca los resets. Para cambiar resets o fijar valores exactos, usá el editor de personajes (pestaña Buscar), con el personaje desconectado.'],
  },
  '/makemob': {
    syntax: '/makemob', title: 'Invocar monstruos',
    description: 'Crea monstruos en tu posición (de 1 a 50). No funciona en zona segura ni con NPCs.',
    args: [
      { name: 'monster', label: 'Monstruo', kind: 'monster' },
      { name: 'amount', label: 'Cantidad', kind: 'number', min: 1, max: 50 },
    ],
  },
  '/makeset': {
    syntax: '/makeset', title: 'Crear set completo',
    description: 'Crea casco, armadura, pantalón, guantes y botas del mismo número de set (las piezas que existan) en tu inventario.',
    args: [
      { name: 'type', label: 'Set', kind: 'number', min: 0, help: 'Índice del set: el mismo en las secciones 7 a 11 (ej. 1 = Dragon).' },
      { name: 'level', label: 'Nivel', kind: 'number', min: 0, max: MAX_ITEM_LEVEL },
      { name: 'luck', label: 'Suerte', kind: 'choice', choices: [{ value: '0', label: 'No' }, { value: '1', label: 'Sí' }] },
      { name: 'option', label: 'Opción', kind: 'number', min: 0, max: MAX_ITEM_OPTION },
      { name: 'exc', label: 'Excelentes', kind: 'number', min: 0, max: 63, help: 'Suma de bits: 1, 2, 4, 8, 16, 32 (63 = todas).' },
      { name: 'set', label: 'Ancient', kind: 'number', min: 0, max: 10, help: '0 = no; 5/9 = conjunto 1 con +5/+10; 6/10 = conjunto 2.' },
    ],
  },
  '/banacc': {
    syntax: '/banacc', title: 'Banear cuenta (en el juego)',
    description: 'Bloquea la cuenta del personaje y lo desconecta. No pide motivo ni queda en la auditoría de la web: preferí banear desde la pestaña Buscar.',
    args: [player()],
  },
  '/banchar': {
    syntax: '/banchar', title: 'Banear personaje (en el juego)',
    description: 'Bloquea el personaje y lo desconecta. No queda en la auditoría de la web.',
    args: [player()],
  },
  '/banchat': {
    syntax: '/banchat', title: 'Silenciar',
    description: 'Le prohíbe hablar al personaje durante los minutos indicados.',
    args: [player(), { name: 'minutes', label: 'Minutos', kind: 'number', min: 1 }],
  },
  '/unbanacc': {
    syntax: '/unbanacc', title: 'Desbanear cuenta (en el juego)',
    description: 'Desbloquea la cuenta. Va el NOMBRE DE LA CUENTA, no del personaje.',
    args: [{ name: 'account', label: 'Cuenta', kind: 'text', help: 'Nombre de cuenta (4 a 10 caracteres).' }],
  },
  '/unbanchar': {
    syntax: '/unbanchar', title: 'Desbanear personaje (en el juego)',
    description: 'Desbloquea el personaje (puede estar desconectado).',
    args: [player('Personaje', 'No hace falta que esté conectado.')],
  },
  '/unbanchat': {
    syntax: '/unbanchat', title: 'Quitar silencio',
    description: 'Le devuelve el chat al personaje.',
    args: [player()],
  },
  '/drop': {
    syntax: '/drop', title: 'Tirar item al piso',
    description: 'Como /make, pero el item cae al piso en tu posición.', args: [],
  },
  '/setpk': {
    syntax: '/setpk', title: 'Cambiar estado PK',
    description: 'Fija el nivel PK del personaje (0 a 6; 3 = normal).',
    args: [player(), { name: 'pk', label: 'Nivel PK', kind: 'number', min: 0, max: 6 }],
  },
  '/setvip': {
    syntax: '/setvip', title: 'Dar VIP (en el juego)',
    description: 'Cambia el nivel de cuenta y los días. Preferí la pestaña VIP: queda auditado.',
    args: [player(), { name: 'level', label: 'Nivel', kind: 'number', min: 0, max: 3 }, { name: 'days', label: 'Días', kind: 'number', min: 0 }],
  },
  '/moveall': {
    syntax: '/moveall', title: 'Mover a todos',
    description: 'Teletransporta a todos los conectados a un mapa y coordenadas.',
    args: [{ name: 'map', label: 'Mapa', kind: 'map' }, { name: 'x', label: 'X', kind: 'number', min: 0, max: 255 }, { name: 'y', label: 'Y', kind: 'number', min: 0, max: 255 }],
  },
  '/moveguild': {
    syntax: '/moveguild', title: 'Mover una guild',
    description: 'Teletransporta a los miembros conectados de una guild.',
    args: [{ name: 'guild', label: 'Guild', kind: 'text' }, { name: 'map', label: 'Mapa', kind: 'map' }, { name: 'x', label: 'X', kind: 'number', min: 0, max: 255 }, { name: 'y', label: 'Y', kind: 'number', min: 0, max: 255 }],
  },
  '/bcstart': { syntax: '/bcstart', title: 'Iniciar Blood Castle', description: 'Fuerza el inicio de Blood Castle.', args: [] },
  '/dsstart': { syntax: '/dsstart', title: 'Iniciar Devil Square', description: 'Fuerza el inicio de Devil Square.', args: [] },
  '/ccstart': { syntax: '/ccstart', title: 'Iniciar Chaos Castle', description: 'Fuerza el inicio de Chaos Castle.', args: [] },
  '/setbuff': {
    syntax: '/setbuff', title: 'Dar o quitar buff',
    description: 'Agrega un efecto al personaje (o lo quita si ya lo tiene). -1 quita todos.',
    args: [player(), { name: 'effect', label: 'Efecto', kind: 'number', min: -1 }, { name: 'type', label: 'Tipo', kind: 'number', min: 0 }, { name: 'duration', label: 'Duración (s)', kind: 'number', min: 0 }],
  },

  // ----------------------------------------------------- de jugadores
  '/move': {
    syntax: '/move', title: 'Viajar',
    description: 'Viaja a un destino de Move.txt (cobra zen y pide nivel mínimo).',
    args: [{ name: 'dest', label: 'Destino', kind: 'move' }],
  },
  '/money': {
    syntax: '/money', title: 'Sumar zen a uno mismo',
    description: 'Suma zen al propio personaje (con 0 o negativo lo deja en 0).',
    args: [{ name: 'amount', label: 'Zen', kind: 'number', min: 0, max: 2_000_000_000 }],
  },
  '/post': { syntax: '/post', title: 'Mensaje global', description: 'Mensaje a todo el servidor.', args: [{ name: 'msg', label: 'Mensaje', kind: 'text', rest: true }] },
  '/addstr': { syntax: '/addstr', title: 'Sumar fuerza', description: 'Pasa puntos libres a Fuerza.', args: [{ name: 'pts', label: 'Puntos', kind: 'number', min: 1 }] },
  '/addagi': { syntax: '/addagi', title: 'Sumar agilidad', description: 'Pasa puntos libres a Agilidad.', args: [{ name: 'pts', label: 'Puntos', kind: 'number', min: 1 }] },
  '/addvit': { syntax: '/addvit', title: 'Sumar vitalidad', description: 'Pasa puntos libres a Vitalidad.', args: [{ name: 'pts', label: 'Puntos', kind: 'number', min: 1 }] },
  '/addene': { syntax: '/addene', title: 'Sumar energía', description: 'Pasa puntos libres a Energía.', args: [{ name: 'pts', label: 'Puntos', kind: 'number', min: 1 }] },
  '/addcmd': { syntax: '/addcmd', title: 'Sumar command', description: 'Pasa puntos libres a Command (solo Dark Lord).', args: [{ name: 'pts', label: 'Puntos', kind: 'number', min: 1 }] },
  '/pkclear': { syntax: '/pkclear', title: 'Limpiar PK', description: 'Limpia el estado de asesino (cobra zen según el VIP).', args: [] },
  '/reset': { syntax: '/reset', title: 'Reset', description: 'Hace un reset (pide nivel y zen según el VIP).', args: [] },
  '/readd': { syntax: '/readd', title: 'Redistribuir puntos', description: 'Devuelve los stats a los de la clase y deja la diferencia como puntos libres.', args: [] },
  '/rename': { syntax: '/rename', title: 'Cambiar nombre', description: 'Renombra el propio personaje (sin guild, en zona segura).', args: [{ name: 'newname', label: 'Nuevo nombre', kind: 'text' }] },
  '/clearinv': { syntax: '/clearinv', title: 'Vaciar inventario', description: 'Borra todo el inventario (no lo equipado). No se puede deshacer.', args: [] },
  '/ware': { syntax: '/ware', title: 'Cambiar baúl', description: 'Cambia al baúl número N (según el VIP).', args: [{ name: 'n', label: 'Baúl', kind: 'number', min: 0 }] },
  '/dcfriend': { syntax: '/dcfriend', title: 'Desconectar cuenta propia', description: 'Desconecta un personaje si sabés la clave de la cuenta.', args: [{ name: 'name', label: 'Personaje', kind: 'text' }, { name: 'pass', label: 'Clave', kind: 'text' }] },
};

/** Arma el texto del comando con los valores cargados (vacíos se omiten al final). */
export function buildCommand(help: CommandHelp, values: Record<string, string>): string {
  const parts = [help.syntax];
  const args = help.args.map((a) => (values[a.name] ?? '').trim());
  // Los argumentos vacíos al final se pueden omitir; en el medio, el servidor
  // leería el siguiente en su lugar, así que se completan con 0
  let last = args.length - 1;
  while (last >= 0 && !args[last]) last--;
  for (let i = 0; i <= last; i++) parts.push(args[i] || '0');
  return parts.join(' ');
}

export type CommandStatus = { enabled: boolean; gm: boolean; row: CommandRow | null };

/** Estado del comando en CommandManager.txt (habilitado para AL0 y si pide GM). */
export function commandStatus(syntax: string): CommandStatus {
  const row = catalog.commands.find((c) => c.syntax === syntax) ?? null;
  return { row, enabled: !!row && row.enabled.some(Boolean), gm: row?.gmLevel != null };
}

export function mapName(number: number): string {
  return catalog.maps.find((m) => m.number === number)?.name ?? `Mapa ${number}`;
}
