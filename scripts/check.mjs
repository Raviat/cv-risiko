#!/usr/bin/env node
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const DIR = 'upload';
const REQUIRED = ['<!DOCTYPE html>', '</html>', 'Kein Medizinprodukt'];
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const up = (p) => join(root, DIR, p);
const fail = (msg) => { console.error('FEHLER: ' + msg); process.exitCode = 1; };

const html = readFileSync(up('index.html'), 'utf8');
for (const tag of REQUIRED) if (!html.includes(tag)) fail('fehlt in index.html: ' + tag);

let n = 0;
for (const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
  n++;
  if (!m[1].trim()) continue;
  try { new vm.Script(m[1], { filename: `index-script-${n}.js` }); }
  catch (e) { fail(`index.html Skript #${n}: ${e.message}`); }
}

function walk(dir, acc = []) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, f.name);
    if (f.isDirectory()) walk(p, acc);
    else if (f.name.endsWith('.js')) acc.push(p);
  }
  return acc;
}
for (const p of walk(join(root, DIR, 'js'))) {
  const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8' });
  if (r.status !== 0) fail(`${p}: ${r.stderr || r.stdout}`);
}

if (!existsSync(up('css/app.css'))) fail('css/app.css fehlt');

// DOM-Abgleich: jede in app.js per $('id') angesprochene ID existiert in index.html,
// jeder Einheiten-Button zeigt auf ein Feld mit data-kind.
const app = readFileSync(up('js/app.js'), 'utf8');
const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
for (const m of app.matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)) {
  if (!ids.has(m[1])) fail(`app.js nutzt #${m[1]}, fehlt in index.html`);
}
for (const m of html.matchAll(/data-for="([^"]+)"/g)) {
  const re = new RegExp(`id="${m[1]}"[^>]*data-kind="`);
  if (!re.test(html)) fail(`Einheiten-Button für #${m[1]} ohne Feld mit data-kind`);
}
if (!process.exitCode) console.log(`OK: index.html + ${walk(join(root, DIR, 'js')).length} JS-Dateien syntaktisch gültig`);
