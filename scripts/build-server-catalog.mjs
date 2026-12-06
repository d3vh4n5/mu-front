// Genera src/data/server-catalog.json a partir de los archivos del servidor
// (repo mu-server-config): items, opciones, sets ancient, mapas, /move,
// monstruos y la tabla de comandos. Lo usa la pestaña "Herramientas GM" de
// /admin para armar comandos fieles a lo que el GameServer acepta.
//
// No corre en el build (Vercel no tiene mu-server-config): correrlo a mano
// cuando cambien esos archivos y commitear el JSON.
//
//   node scripts/build-server-catalog.mjs [ruta a mu-server-config]

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const serverDir = resolve(process.argv[2] ?? join(here, '..', '..', 'mu-server-config'));
const outFile = join(here, '..', 'src', 'data', 'server-catalog.json');

const read = (rel) => readFileSync(join(serverDir, rel), 'latin1');

/** Separa una línea en campos, respetando "texto entre comillas". */
function tokens(line) {
  const out = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2]);
  return out;
}

/** Líneas con datos: sin comentarios ni vacías. */
function dataLines(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s\/\/.*$/, '').trim())
    .filter((l) => l && !l.startsWith('//'));
}

/** "07,012" -> [7, 12] */
const itemRef = (s) => s.split(',').map(Number);
const num = (s) => (s === '*' ? null : Number(s));

// ------------------------------------------------------------------ Item.txt
function parseItems() {
  const items = [];
  let section = null;
  let header = null;
  for (const raw of read('Data/Item/Item.txt').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('//Type')) {
      header = tokens(line.slice(2));
      continue;
    }
    if (line.startsWith('//')) continue;
    if (line === 'end') {
      section = null;
      continue;
    }
    if (section === null) {
      section = Number(line);
      continue;
    }
    const cols = tokens(line);
    const row = Object.fromEntries(header.map((h, i) => [h, cols[i]]));
    const classes = ['DW', 'DK', 'FE', 'MG', 'DL'].filter((c) => row[c] !== undefined);
    items.push({
      section,
      index: Number(row.Type),
      name: row.Name,
      slot: num(row.Slot),
      skill: Number(row.Skill) > 0,
      size: [Number(row.Width), Number(row.Height)],
      hasOption: row.HaveOption === '1',
      drops: row.DropItem === '1',
      reqLevel: row.ReqLevel !== undefined ? Number(row.ReqLevel) : null,
      // 0 = no la usa; 1 = desde la 1ra clase; 2 = desde la 2da clase
      classes: classes.length
        ? Object.fromEntries(classes.map((c) => [c, Number(row[c])]))
        : null,
    });
  }
  return items;
}

// ------------------------------------------------------------ ItemOption.txt
// Cada fila aplica a un rango de items. Index: 0 skill, 1 suerte,
// 2 opción adicional, 3..8 excelentes (bit en la columna Excellent), 9+ fijas.
function parseItemOptions() {
  return dataLines(read('Data/Item/ItemOption.txt'))
    .filter((l) => l !== 'end')
    .map((l) => {
      const [index, optionIndex, value, min, max, skill, luck, additional, excellent] = tokens(l);
      return {
        index: Number(index),
        option: Number(optionIndex),
        value: Number(value),
        min: itemRef(min),
        max: itemRef(max),
        skill: num(skill),
        luck: num(luck),
        additional: num(additional),
        excellent: num(excellent),
      };
    });
}

// ------------------------------------------------------- sets (ancient)
function parseSets() {
  const names = {};
  for (const l of dataLines(read('Data/Item/SetItemOption.txt'))) {
    if (l === 'end') continue;
    const [index, name] = tokens(l);
    names[index] = name;
  }
  const items = [];
  for (const l of dataLines(read('Data/Item/SetItemType.txt'))) {
    if (l === 'end') continue;
    const [ref, statType, opt1, opt2] = tokens(l);
    const [section, index] = itemRef(ref);
    items.push({
      section,
      index,
      statType: Number(statType),
      tiers: [Number(opt1), Number(opt2)].map((o) => (o > 0 ? { option: o, name: names[o] ?? `Set ${o}` } : null)),
    });
  }
  return items;
}

// ------------------------------------------------------- nombres por nivel
function parseItemLevels() {
  return dataLines(read('Data/Item/ItemLevel.txt'))
    .filter((l) => l !== 'end')
    .map((l) => {
      const [ref, level, name] = tokens(l);
      const [section, index] = itemRef(ref);
      return { section, index, level: Number(level), name };
    });
}

// ------------------------------------------------------- mapas y /move
function parseMaps() {
  return dataLines(read('Data/MapManager.txt'))
    .filter((l) => l !== 'end')
    .map((l) => {
      const t = tokens(l);
      return { number: Number(t[0]), name: t[t.length - 1] };
    });
}

function parseMoves() {
  const gates = new Map();
  for (const l of dataLines(read('Data/Move/Gate.txt'))) {
    if (l === 'end') continue;
    const [index, , map, x1, y1, x2, y2] = tokens(l).map(Number);
    gates.set(index, { map, x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) });
  }
  return dataLines(read('Data/Move/Move.txt'))
    .filter((l) => l !== 'end')
    .map((l) => {
      const t = tokens(l);
      const gate = gates.get(Number(t[t.length - 1]));
      return {
        name: t[1],
        money: Number(t[2]),
        minLevel: num(t[3]),
        map: gate?.map ?? null,
        x: gate?.x ?? null,
        y: gate?.y ?? null,
      };
    });
}

// ------------------------------------------------------- monstruos
function parseMonsters() {
  return dataLines(read('Data/Monster/MonsterList.txt'))
    .filter((l) => l !== 'end' && /^\d/.test(l))
    .map((l) => {
      const [index, type, name, level] = tokens(l);
      return { index: Number(index), npc: type !== '0', name, level: Number(level) };
    });
}

// ------------------------------------------------------- comandos
function parseCommands() {
  return dataLines(read('Data/CommandManager.txt'))
    .filter((l) => l !== 'end')
    .map((l) => {
      const t = tokens(l);
      return {
        index: Number(t[0]),
        enabled: t.slice(1, 5).map((v) => v === '1'),
        syntax: t[5],
        delay: Number(t[6]),
        gmLevel: num(t[7]),
        minLevel: num(t[8]),
        maxLevel: num(t[9]),
        minReset: num(t[10]),
        maxReset: num(t[11]),
        money: t.slice(12, 16).map(Number),
      };
    });
}

const catalog = {
  generatedFrom: 'mu-server-config',
  generatedAt: new Date().toISOString(),
  items: parseItems(),
  itemOptions: parseItemOptions(),
  sets: parseSets(),
  itemLevels: parseItemLevels(),
  maps: parseMaps(),
  moves: parseMoves(),
  monsters: parseMonsters(),
  commands: parseCommands(),
};

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(catalog) + '\n');
console.log(
  `server-catalog.json: ${catalog.items.length} items, ${catalog.sets.length} piezas ancient, ` +
    `${catalog.maps.length} mapas, ${catalog.moves.length} destinos /move, ` +
    `${catalog.monsters.length} monstruos, ${catalog.commands.length} comandos`,
);
