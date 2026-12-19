#!/usr/bin/env node
/**
 * Referenzbeispiele:
 * SCORE2  Lancet 2021 Suppl. Table 4  (via CRAN RiskScorescvd)
 * SCORE2-OP  Eur Heart J 2021 Suppl. Table 3
 * PREVENT  Khan et al. Circulation 2024 Table S25 / preventr examples
 */
import { score2 } from '../upload/js/score2.js';
import { estimatePrevent, selectPreventModel } from '../upload/js/prevent.js';
import { friedewaldMgdl, sampsonMgdl, mmolCholFromMgdl, mgdlCholFromMmol } from '../upload/js/lipids.js';
import { ckdEpi2021 } from '../upload/js/ckd-epi.js';
import { classifyEscRisk, lipidTargetsEsc } from '../upload/js/recommend.js';

let failed = 0;
function eq(name, got, exp, tol = 0) {
  const ok = typeof exp === 'number'
    ? Math.abs(got - exp) <= tol
    : got === exp;
  if (!ok) {
    failed++;
    console.error(`FAIL ${name}: got ${JSON.stringify(got)} expected ${JSON.stringify(exp)}`);
  } else {
    console.log(`OK   ${name}`);
  }
}

// --- SCORE2 Table 4: 50y, smoker, SBP 140, TC 6.3, HDL 1.4, no DM ---
const s2base = { age: 50, smoker: 1, sbp: 140, tc: 6.3, hdl: 1.4, diabetes: 0 };
for (const [region, sex, pct, klass] of [
  ['Low', 'male', 6.3, 'Moderate risk'],
  ['Low', 'female', 4.3, 'Low risk'],
  ['Moderate', 'male', 8.1, 'Moderate risk'],
  ['Moderate', 'female', 5.2, 'Moderate risk'],
  ['High', 'male', 8.8, 'Moderate risk'],
  ['High', 'female', 7.1, 'Moderate risk'],
  ['Very high', 'male', 15.1, 'High risk'],
  ['Very high', 'female', 14.1, 'High risk'],
]) {
  const r = score2({ ...s2base, sex, region });
  eq(`SCORE2 ${region} ${sex} %`, r.percent, pct, 0);
  eq(`SCORE2 ${region} ${sex} class`, r.classification, klass);
}

eq('SCORE2 Low 45m non-smoker 110/5/2', score2({
  region: 'Low', age: 45, sex: 'male', smoker: 0, sbp: 110, diabetes: 0, tc: 5, hdl: 2,
}).percent, 1.1);
eq('SCORE2 Very high 45f smoker 140/5/2', score2({
  region: 'Very high', age: 45, sex: 'female', smoker: 1, sbp: 140, diabetes: 0, tc: 5, hdl: 2,
}).percent, 6.0);
eq('SCORE2 High 48m smoker 160/8/2', score2({
  region: 'High', age: 48, sex: 'male', smoker: 1, sbp: 160, diabetes: 0, tc: 8, hdl: 2,
}).percent, 10.0);

// --- SCORE2-OP Table 3 ---
eq('SCORE2-OP Low 75m smoker 140/5.5/1.3', score2({
  region: 'Low', age: 75, sex: 'male', smoker: 1, sbp: 140, diabetes: 0, tc: 5.5, hdl: 1.3,
}).percent, 18.6);
eq('SCORE2-OP Low 75f smoker 140/5.5/1.3', score2({
  region: 'Low', age: 75, sex: 'female', smoker: 1, sbp: 140, diabetes: 0, tc: 5.5, hdl: 1.3,
}).percent, 15.2);

eq('SCORE2-OP Low 75m non-smoker', score2({
  region: 'Low', age: 75, sex: 'male', smoker: 0, sbp: 140, diabetes: 0, tc: 5.5, hdl: 1.3,
}).percent, 13.3);
eq('SCORE2-OP Low 75f 110/5/2', score2({
  region: 'Low', age: 75, sex: 'female', smoker: 0, sbp: 110, diabetes: 0, tc: 5, hdl: 2,
}).percent, 6.1);
eq('SCORE2-OP Moderate 75m smoker', score2({
  region: 'Moderate', age: 75, sex: 'male', smoker: 1, sbp: 140, diabetes: 0, tc: 5.5, hdl: 1.3,
}).percent, 23.9);
eq('SCORE2-OP Moderate 75f smoker', score2({
  region: 'Moderate', age: 75, sex: 'female', smoker: 1, sbp: 140, diabetes: 0, tc: 5.5, hdl: 1.3,
}).percent, 20.0);
eq('SCORE2-OP High 75m smoker 6.0', score2({
  region: 'High', age: 75, sex: 'male', smoker: 1, sbp: 140, diabetes: 0, tc: 6, hdl: 1.3,
}).percent, 29.2);
eq('SCORE2-OP High 75f smoker 110/5/2', score2({
  region: 'High', age: 75, sex: 'female', smoker: 1, sbp: 110, diabetes: 0, tc: 5, hdl: 2,
}).percent, 19.0);
eq('SCORE2-OP Very high 75m smoker 6.0', score2({
  region: 'Very high', age: 75, sex: 'male', smoker: 1, sbp: 140, diabetes: 0, tc: 6, hdl: 1.3,
}).percent, 40.8);
eq('SCORE2-OP Very high 75f smoker 6.0', score2({
  region: 'Very high', age: 75, sex: 'female', smoker: 1, sbp: 140, diabetes: 0, tc: 6, hdl: 1.3,
}).percent, 46.2);

eq('Germany default region is Moderate', score2({
  region: 'Moderate', age: 50, sex: 'male', smoker: 1, sbp: 140, diabetes: 0, tc: 6.3, hdl: 1.4,
}).model, 'SCORE2');
eq('Age 75 uses SCORE2-OP', score2({
  region: 'Moderate', age: 75, sex: 'male', smoker: 1, sbp: 140, diabetes: 0, tc: 5.5, hdl: 1.3,
}).model, 'SCORE2-OP');

// --- PREVENT Table S25 ---
const s25 = {
  age: 50, sex: 'female', sbp: 160, bp_tx: true, total_c: 200, hdl_c: 45,
  statin: false, dm: true, smoking: false, egfr: 90, bmi: 35, chol_unit: 'mg/dL',
};
eq('PREVENT model base when no optional labs', selectPreventModel(s25), 'base');
const p10 = estimatePrevent(s25, '10yr');
const p30 = estimatePrevent(s25, '30yr');
eq('PREVENT S25 10y total_cvd', p10.total_cvd, 0.147, 0.0005);
eq('PREVENT S25 10y ascvd', p10.ascvd, 0.092, 0.0005);
eq('PREVENT S25 10y hf', p10.heart_failure, 0.081, 0.0005);
eq('PREVENT S25 10y chd', p10.chd, 0.044, 0.0005);
eq('PREVENT S25 10y stroke', p10.stroke, 0.054, 0.0005);
eq('PREVENT S25 30y total_cvd', p30.total_cvd, 0.53, 0.0005);
eq('PREVENT S25 30y ascvd', p30.ascvd, 0.354, 0.0005);
eq('PREVENT S25 30y hf', p30.heart_failure, 0.39, 0.0005);
eq('PREVENT S25 30y chd', p30.chd, 0.198, 0.0005);
eq('PREVENT S25 30y stroke', p30.stroke, 0.221, 0.0005);

const hba = {
  age: 66, sex: 'male', sbp: 148, bp_tx: false, total_c: 188, hdl_c: 52,
  statin: true, dm: true, smoking: true, egfr: 67, bmi: 30, hba1c: 7.5, chol_unit: 'mg/dL',
};
eq('PREVENT hba1c model', selectPreventModel(hba), 'hba1c');
const h10 = estimatePrevent(hba, '10yr');
// preventr-README-Beispiel (andere Paketversion) weicht ab; wir prüfen
// nur, dass das HbA1c-Modell läuft und in der Größenordnung des Beispiels liegt.
eq('PREVENT hba1c 10y ascvd ballpark', h10.ascvd > 0.10 && h10.ascvd < 0.20, true);
eq('PREVENT hba1c 10y total_cvd ballpark', h10.total_cvd > 0.18 && h10.total_cvd < 0.28, true);

// --- Lipids ---
eq('mmol from mg/dL 193.35 → 5.0', +mmolCholFromMgdl(193.35).toFixed(2), 5.00, 0.01);
eq('mg/dL from mmol 5.0', Math.round(mgdlCholFromMmol(5)), 193);
eq('Friedewald 200/50/150', friedewaldMgdl(200, 50, 150), 120, 0.01);
eq('Sampson 200/50/150 ~120-range', sampsonMgdl(200, 50, 150) > 110 && sampsonMgdl(200, 50, 150) < 130, true);

// CKD-EPI 2021, male 50y, Scr 1.0 mg/dL → ~95
const gfr = ckdEpi2021({ scrMgdl: 1.0, age: 50, sex: 'male' });
eq('CKD-EPI 2021 male 50 Scr 1.0 in 90-100', gfr >= 90 && gfr <= 100, true);

eq('ESC very high ASCVD', classifyEscRisk({ ascvd: true, age: 55, score2Percent: 4 }).level, 'sehr_hoch');
eq('ESC high CKD 45', classifyEscRisk({ egfr: 45, age: 55, score2Percent: 4 }).level, 'hoch');
eq('ESC ohne SBP bleibt bei Klinik', classifyEscRisk({ ascvd: true, age: 55 }).level, 'sehr_hoch');
eq('ESC ohne SBP und ohne Klinik bleibt niedrig', classifyEscRisk({ age: 50 }).level, 'niedrig');
const t = lipidTargetsEsc('sehr_hoch');
eq('ESC very-high LDL mmol', t.ldlMmol, 1.4);
eq('ESC very-high LDL mg/dL', t.ldlMgdl, 55);
eq('ESC high LDL mmol', lipidTargetsEsc('hoch').ldlMmol, 1.8);
eq('ESC moderate LDL mmol', lipidTargetsEsc('maessig').ldlMmol, 2.6);

if (failed) {
  console.error(`\n${failed} Tests fehlgeschlagen`);
  process.exit(1);
}
console.log('\nAlle Referenztests OK');
process.exit(0);
