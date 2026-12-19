/**
 * Einheiten pro Feld: Umrechnung, Plausibilitätsbereiche, Erkennung falscher Einheit.
 * Faktoren: Cholesterin 38,67 · TG 88,57 (lipids.js) · Glukose 18,016 · Kreatinin 88,4 ·
 * HbA1c IFCC (mmol/mol) = (NGSP % − 2,15) × 10,929 · UACR 1 mg/mmol = 8,84 mg/g ·
 * 1 µkat/L = 60 U/L · Lp(a) 1 mg/dL ≈ 2,5 nmol/L (assayabhängig, nur Näherung).
 * Bereiche sind weite Plausibilitätsgrenzen, keine Normwerte.
 */
import { CHOL_MGDL_PER_MMOL, TG_MGDL_PER_MMOL } from './lipids.js';

const lin = (id, label, f, dec, range) => ({
  id, label, dec, range,
  toB: (x) => x * f,
  fromB: (b) => b / f,
});

export const UNIT_KINDS = {
  chol: { base: 'mmol', units: [
    lin('mmol', 'mmol/L', 1, 2, [0.2, 20]),
    lin('mgdl', 'mg/dL', 1 / CHOL_MGDL_PER_MMOL, 0, [8, 800]),
  ] },
  tg: { base: 'mmol', units: [
    lin('mmol', 'mmol/L', 1, 2, [0.1, 60]),
    lin('mgdl', 'mg/dL', 1 / TG_MGDL_PER_MMOL, 0, [9, 5300]),
  ] },
  hba1c: { base: 'pct', units: [
    { id: 'pct', label: '%', dec: 1, range: [3, 20], toB: (x) => x, fromB: (b) => b },
    { id: 'mmolmol', label: 'mmol/mol', dec: 0, range: [9, 195],
      toB: (x) => x / 10.929 + 2.15, fromB: (b) => (b - 2.15) * 10.929 },
  ] },
  glucose: { base: 'mgdl', units: [
    lin('mgdl', 'mg/dL', 1, 0, [18, 1000]),
    lin('mmol', 'mmol/L', 18.016, 1, [1, 55]),
  ] },
  crea: { base: 'mgdl', units: [
    lin('umol', 'µmol/L', 1 / 88.4, 0, [10, 1800]),
    lin('mgdl', 'mg/dL', 1, 2, [0.1, 20]),
  ] },
  apob: { base: 'mgdl', units: [
    lin('mgdl', 'mg/dL', 1, 0, [10, 400]),
    lin('gl', 'g/L', 100, 2, [0.1, 4]),
  ] },
  lpa: { base: 'nmol', units: [
    lin('nmol', 'nmol/L', 1, 0, [0, 1000]),
    lin('mgdl', 'mg/dL', 2.5, 0, [0, 400]),
  ] },
  crp: { base: 'mgl', units: [
    lin('mgl', 'mg/L', 1, 1, [0, 400]),
    lin('mgdl', 'mg/dL', 10, 2, [0, 40]),
  ] },
  uacr: { base: 'mgg', units: [
    lin('mgg', 'mg/g', 1, 0, [0, 6000]),
    lin('mgmmol', 'mg/mmol', 8.84, 1, [0, 700]),
  ] },
  enzyme: { base: 'ul', units: [
    lin('ul', 'U/L', 1, 0, [0, 100000]),
    lin('ukat', 'µkat/L', 60, 2, [0, 1700]),
  ] },
  height: { base: 'cm', units: [
    lin('cm', 'cm', 1, 0, [100, 230]),
    lin('m', 'm', 100, 2, [1, 2.3]),
  ] },
  weight: { base: 'kg', units: [
    lin('kg', 'kg', 1, 1, [25, 350]),
    lin('lb', 'lb', 0.45359237, 0, [55, 770]),
  ] },
};

export function unitDef(kind, id) {
  const k = UNIT_KINDS[kind];
  if (!k) return null;
  return k.units.find((u) => u.id === id) || k.units[0];
}

export function nextUnit(kind, id) {
  const us = UNIT_KINDS[kind]?.units;
  if (!us) return null;
  const i = us.findIndex((u) => u.id === id);
  return us[(i + 1) % us.length].id;
}

export function toBase(kind, x, unit) {
  if (x == null || !Number.isFinite(x)) return null;
  return unitDef(kind, unit).toB(x);
}

export function fromBase(kind, b, unit) {
  if (b == null || !Number.isFinite(b)) return null;
  return unitDef(kind, unit).fromB(b);
}

export function convert(kind, x, from, to) {
  return fromBase(kind, toBase(kind, x, from), to);
}

const inRange = (u, x) => x >= u.range[0] && x <= u.range[1];

/** Passt der Wert nicht zur gewählten, aber eindeutig zu genau einer anderen Einheit → deren id, sonst null. */
export function suggestUnit(kind, x, current) {
  if (x == null || !Number.isFinite(x)) return null;
  const k = UNIT_KINDS[kind];
  if (!k) return null;
  if (inRange(unitDef(kind, current), x)) return null;
  const fits = k.units.filter((u) => u.id !== current && inRange(u, x));
  return fits.length === 1 ? fits[0].id : null;
}

/** Deutsche und englische Schreibweise: "5,2" und "5.2". Leer/ungültig → null. */
export function parseNum(s) {
  if (s == null) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  const t = String(s).replace(/\s/g, '').replace(',', '.');
  if (!t || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Number(t);
}

/** Komma als Dezimaltrenner, Nullen am Ende weg. */
export function formatNum(x, d = 2) {
  if (x == null || !Number.isFinite(x)) return '';
  let s = x.toFixed(d);
  if (d > 0) s = s.replace(/\.?0+$/, '');
  if (s === '-0') s = '0';
  return s.replace('.', ',');
}
