#!/usr/bin/env node
/** Kindermodus: Schwellen aus NHLBI 2011 Tab. 9-1 und EAS-FH-Kinderkonsensus (2026-Kriterien). */
import { isChild, assessChild, fhAssessment, lpaAssessment, tgCuts } from '../upload/js/pediatric.js';

let failed = 0;
const eq = (name, got, exp) => {
  if (got !== exp) { failed++; console.error(`FAIL ${name}: got ${JSON.stringify(got)} expected ${JSON.stringify(exp)}`); }
  else console.log(`OK   ${name}`);
};
const lvl = (a, key) => a.rows.find((r) => r.key === key)?.level;

eq('isChild 5', isChild(5), true);
eq('isChild 17', isChild(17), true);
eq('isChild 18', isChild(18), false);
eq('isChild leer', isChild(null), false);
eq('TG-Grenzen <10 J.', tgCuts(8).join(), '75,100');
eq('TG-Grenzen ≥10 J.', tgCuts(12).join(), '90,130');

let a = assessChild({ age: 8, tcMg: 165, ldlMg: 100, hdlMg: 50, tgMg: 60, nonHdlMg: 115 });
eq('unauffällig gesamt', a.overall, 'ok');
a = assessChild({ age: 8, tcMg: 170, ldlMg: 110, hdlMg: 45, tgMg: 75, nonHdlMg: 120 });
eq('TC 170 grenzwertig', lvl(a, 'tc'), 'border');
eq('LDL 110 grenzwertig', lvl(a, 'ldl'), 'border');
eq('HDL 45 grenzwertig', lvl(a, 'hdl'), 'border');
eq('TG 75 (8 J.) grenzwertig', lvl(a, 'tg'), 'border');
a = assessChild({ age: 8, tcMg: 200, ldlMg: 130, hdlMg: 39, tgMg: 100, nonHdlMg: 145 });
eq('TC 200 erhöht', lvl(a, 'tc'), 'high');
eq('LDL 130 erhöht', lvl(a, 'ldl'), 'high');
eq('HDL 39 niedrig', lvl(a, 'hdl'), 'high');
eq('TG 100 (8 J.) erhöht', lvl(a, 'tg'), 'high');
eq('Non-HDL 145 erhöht', lvl(a, 'nonHdl'), 'high');
a = assessChild({ age: 13, tgMg: 100 });
eq('TG 100 (13 J.) grenzwertig', lvl(a, 'tg'), 'border');

// FH (EAS 2026): > 4,5 / > 3,5 / > 3,0 mmol/L
const mg = (m) => m * 38.67;
eq('FH: 4,6 ohne Familie → klinisch', fhAssessment({ ldlMg: mg(4.6) }).status, 'clinical');
eq('FH: 4,4 ohne Familie → nein', fhAssessment({ ldlMg: mg(4.4) }).status, 'none');
eq('FH: 3,6 + Elternteil Chol hoch → klinisch', fhAssessment({ ldlMg: mg(3.6), parentHighChol: true }).status, 'clinical');
eq('FH: 3,6 + frühe Familien-KHK → klinisch', fhAssessment({ ldlMg: mg(3.6), familyPremature: true }).status, 'clinical');
eq('FH: 3,4 + Elternteil Chol hoch → nein', fhAssessment({ ldlMg: mg(3.4), parentHighChol: true }).status, 'none');
eq('FH: 3,1 + Elternteil genetisch → klinisch', fhAssessment({ ldlMg: mg(3.1), parentFhGenetic: true }).status, 'clinical');
eq('FH: 2,9 + Elternteil genetisch → nein', fhAssessment({ ldlMg: mg(2.9), parentFhGenetic: true }).status, 'none');
eq('FH: genetisch beim Kind → definitiv', fhAssessment({ childFhGenetic: true }).status, 'definite');
eq('FH: ohne LDL → unbekannt', fhAssessment({}).status, 'unknown');
eq('Gesamt bei klinischer FH erhöht', assessChild({ age: 9, ldlMg: mg(4.8) }).overall, 'high');

// Lp(a)
eq('Lp(a) fehlt, 7 J.', lpaAssessment({ age: 7, lpaHigh: null }).status, 'missing');
eq('Lp(a) hoch', lpaAssessment({ age: 7, lpaHigh: true }).status, 'high');
eq('Lp(a) normal', lpaAssessment({ age: 7, lpaHigh: false }).status, 'ok');
eq('Hinweis <5 J.', assessChild({ age: 4, tcMg: 150 }).notes.some((n) => n.includes('ab 5 Jahren')), true);

if (failed) { console.error(`${failed} Test(s) fehlgeschlagen`); process.exit(1); }
console.log('Alle Kinder-Tests bestanden');
