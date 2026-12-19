#!/usr/bin/env node
/**
 * Einheiten pro Feld: Umrechnung, Erkennung falscher Einheit, deutsches Zahlenformat.
 * Faktoren: Cholesterin 38,67; TG 88,57; Glukose 18,016; Kreatinin 88,4;
 * HbA1c IFCC = (NGSP − 2,15) × 10,929; UACR 1 mg/mmol = 8,84 mg/g; 1 µkat/L = 60 U/L.
 */
import {
  convert, toBase, suggestUnit, parseNum, formatNum, nextUnit, unitDef, UNIT_KINDS,
} from '../upload/js/units.js';

let failed = 0;
function eq(name, got, exp, tol = 0) {
  const ok = typeof exp === 'number' && typeof got === 'number'
    ? Math.abs(got - exp) <= tol
    : got === exp;
  if (!ok) {
    failed++;
    console.error(`FAIL ${name}: got ${JSON.stringify(got)} expected ${JSON.stringify(exp)}`);
  } else {
    console.log(`OK   ${name}`);
  }
}

// Umrechnung
eq('Chol 5 mmol → mg/dL', convert('chol', 5, 'mmol', 'mgdl'), 193.35, 0.01);
eq('Chol 200 mg/dL → mmol', convert('chol', 200, 'mgdl', 'mmol'), 5.172, 0.001);
eq('TG 150 mg/dL → mmol', convert('tg', 150, 'mgdl', 'mmol'), 1.694, 0.001);
eq('HbA1c 6,5 % → mmol/mol', convert('hba1c', 6.5, 'pct', 'mmolmol'), 47.54, 0.01);
eq('HbA1c 48 mmol/mol → %', convert('hba1c', 48, 'mmolmol', 'pct'), 6.542, 0.001);
eq('Glukose 5,5 mmol → mg/dL', convert('glucose', 5.5, 'mmol', 'mgdl'), 99.09, 0.01);
eq('Kreatinin 88,4 µmol → mg/dL', convert('crea', 88.4, 'umol', 'mgdl'), 1.0, 1e-9);
eq('ApoB 0,9 g/L → mg/dL', convert('apob', 0.9, 'gl', 'mgdl'), 90, 1e-9);
eq('Größe 1,78 m → cm', convert('height', 1.78, 'm', 'cm'), 178, 1e-9);
eq('UACR 3 mg/mmol → mg/g', convert('uacr', 3, 'mgmmol', 'mgg'), 26.52, 0.001);
eq('CRP 0,5 mg/dL → mg/L', convert('crp', 0.5, 'mgdl', 'mgl'), 5, 1e-9);
eq('ALT 0,5 µkat/L → U/L', convert('enzyme', 0.5, 'ukat', 'ul'), 30, 1e-9);
eq('Lp(a) 50 mg/dL → nmol/L (≈)', convert('lpa', 50, 'mgdl', 'nmol'), 125, 1e-9);
eq('toBase null bleibt null', toBase('chol', null, 'mmol'), null);
eq('Rundreise Chol', convert('chol', convert('chol', 5.2, 'mmol', 'mgdl'), 'mgdl', 'mmol'), 5.2, 1e-9);

// Erkennung: Wert passt nicht zur gewählten, aber zu einer anderen Einheit
eq('Chol 210 in mmol → mg/dL', suggestUnit('chol', 210, 'mmol'), 'mgdl');
eq('HDL 45 in mmol → mg/dL', suggestUnit('chol', 45, 'mmol'), 'mgdl');
eq('Chol 5,2 in mg/dL → mmol', suggestUnit('chol', 5.2, 'mgdl'), 'mmol');
eq('Chol 5,2 in mmol passt', suggestUnit('chol', 5.2, 'mmol'), null);
eq('Chol 15 in mmol nicht eindeutig', suggestUnit('chol', 15, 'mmol'), null);
eq('HbA1c 42 in % → mmol/mol', suggestUnit('hba1c', 42, 'pct'), 'mmolmol');
eq('HbA1c 5,8 in mmol/mol → %', suggestUnit('hba1c', 5.8, 'mmolmol'), 'pct');
eq('Größe 1,8 in cm → m', suggestUnit('height', 1.8, 'cm'), 'm');
eq('Glukose 95 in mmol → mg/dL', suggestUnit('glucose', 95, 'mmol'), 'mgdl');
eq('Kreatinin 80 in mg/dL → µmol', suggestUnit('crea', 80, 'mgdl'), 'umol');
eq('TG 160 in mmol → mg/dL', suggestUnit('tg', 160, 'mmol'), 'mgdl');
eq('ApoB 95 in g/L → mg/dL', suggestUnit('apob', 95, 'gl'), 'mgdl');

// Zahlen
eq('parseNum Komma', parseNum('5,2'), 5.2);
eq('parseNum Punkt', parseNum('5.2'), 5.2);
eq('parseNum leer', parseNum(''), null);
eq('parseNum Text', parseNum('abc'), null);
eq('parseNum Leerzeichen', parseNum(' 120 '), 120);
eq('formatNum 2 Stellen', formatNum(5.172, 2), '5,17');
eq('formatNum ohne Nullen', formatNum(5.2, 2), '5,2');
eq('formatNum ganzzahlig', formatNum(193.35, 0), '193');
eq('formatNum null', formatNum(null, 2), '');

// Einheiten-Umschalter
eq('nextUnit Chol mmol → mg/dL', nextUnit('chol', 'mmol'), 'mgdl');
eq('nextUnit Chol mg/dL → mmol', nextUnit('chol', 'mgdl'), 'mmol');
eq('Label mg/dL', unitDef('chol', 'mgdl').label, 'mg/dL');
eq('Jede Art hat ≥ 2 Einheiten', Object.values(UNIT_KINDS).every((k) => k.units.length >= 2), true);

if (failed) {
  console.error(`\n${failed} Einheiten-Tests fehlgeschlagen`);
  process.exit(1);
}
console.log('\nAlle Einheiten-Tests OK');
process.exit(0);
