/**
 * AHA PREVENT (Khan et al. Circulation 2024;149:430-449).
 * Transformation und Logit wie CRAN preventr / maxweiss10 prevent-calculator.
 * Eingaben: Alter 30–79, Lipide in mg/dL (oder chol_unit: 'mmol/L').
 */
import { PREVENT_COEFFS } from './prevent-coeffs.js';

const CHOL_TO_MMOL = 0.02586;
const HALF_UP_EPS = Math.sqrt(Number.EPSILON);
const OUTCOMES = ['total_cvd', 'ascvd', 'heart_failure', 'chd', 'stroke'];

function bin(v) {
  if (v === true || v === 1 || v === '1') return 1;
  if (v === false || v === 0 || v === '0' || v == null) return 0;
  return Number(v) ? 1 : 0;
}

function roundHalfUp(val, digits) {
  if (!Number.isFinite(val)) return val;
  const s = Math.sign(val);
  let res = Math.abs(val) * Math.pow(10, digits);
  res = res + 0.5 + HALF_UP_EPS;
  res = Math.trunc(res);
  res = res / Math.pow(10, digits);
  return res * s;
}

function present(v) {
  return v !== undefined && v !== null && v !== '' && !Number.isNaN(Number(v));
}

export function selectPreventModel(inp) {
  const hasU = present(inp.uacr);
  const hasH = present(inp.hba1c);
  const hasS = present(inp.sdi);
  const n = [hasU, hasH, hasS].filter(Boolean).length;
  if (n >= 2) return 'full';
  if (hasU) return 'uacr';
  if (hasH) return 'hba1c';
  if (hasS) return 'sdi';
  return 'base';
}

function buildTerms(inp) {
  const mgdl = (inp.chol_unit || 'mg/dL') === 'mg/dL';
  const age0 = inp.age;
  const sbp = inp.sbp, bmi = inp.bmi, egfr = inp.egfr;
  const dm = bin(inp.dm), smoking = bin(inp.smoking);
  const bp_tx = bin(inp.bp_tx), statin = bin(inp.statin);
  const age = (age0 - 55) / 10;
  const non_hdl_c = mgdl
    ? (inp.total_c - inp.hdl_c) * CHOL_TO_MMOL - 3.5
    : (inp.total_c - inp.hdl_c) - 3.5;
  const hdl_c = mgdl
    ? (inp.hdl_c * CHOL_TO_MMOL - 1.3) / 0.3
    : (inp.hdl_c - 1.3) / 0.3;
  const sbp_gte_110 = (Math.max(sbp, 110) - 130) / 20;
  const t = {
    age,
    age_squared: age * age,
    non_hdl_c,
    hdl_c,
    sbp_lt_110: (Math.min(sbp, 110) - 110) / 20,
    sbp_gte_110,
    dm,
    smoking,
    bmi_lt_30: (Math.min(bmi, 30) - 25) / 5,
    bmi_gte_30: (Math.max(bmi, 30) - 30) / 5,
    egfr_lt_60: (Math.min(egfr, 60) - 60) / -15,
    egfr_gte_60: (Math.max(egfr, 60) - 90) / -15,
    bp_tx,
    statin,
    bp_tx_sbp_gte_110: bp_tx * sbp_gte_110,
    statin_non_hdl_c: statin * non_hdl_c,
    age_non_hdl_c: age * non_hdl_c,
    age_hdl_c: age * hdl_c,
    age_sbp_gte_110: age * sbp_gte_110,
    age_dm: age * dm,
    age_smoking: age * smoking,
    age_bmi_gte_30: age * ((Math.max(bmi, 30) - 30) / 5),
    age_egfr_lt_60: age * ((Math.min(egfr, 60) - 60) / -15),
    constant: 1,
  };
  const sdi = present(inp.sdi) ? Number(inp.sdi) : NaN;
  const hasSdi = !Number.isNaN(sdi);
  t.sdi_4_to_6 = (hasSdi && sdi >= 4 && sdi <= 6) ? 1 : 0;
  t.sdi_7_to_10 = (hasSdi && sdi >= 7 && sdi <= 10) ? 1 : 0;
  t.missing_sdi = hasSdi ? 0 : 1;
  const hasUacr = present(inp.uacr);
  t.ln_uacr = hasUacr ? Math.log(Number(inp.uacr)) : 0;
  t.missing_uacr = hasUacr ? 0 : 1;
  const hasHba1c = present(inp.hba1c);
  t.hba1c_dm = (hasHba1c && dm === 1) ? (Number(inp.hba1c) - 5.3) : 0;
  t.hba1c_no_dm = (hasHba1c && dm === 0) ? (Number(inp.hba1c) - 5.3) : 0;
  t.missing_hba1c = hasHba1c ? 0 : 1;
  return t;
}

export function estimatePrevent(inp, time = '10yr', model) {
  const m = model || selectPreventModel(inp);
  const table = PREVENT_COEFFS[m + '_' + time];
  if (!table) throw new Error('Keine PREVENT-Koeffizienten für ' + m + '_' + time);
  const terms = buildTerms(inp);
  const sex = inp.sex === 'male' || inp.sex === 'm' ? 'male' : 'female';
  const out = { model: m, time };
  for (const oc of OUTCOMES) {
    const col = table.cols[sex + '_' + oc];
    let lp = 0;
    for (let i = 0; i < table.terms.length; i++) lp += col[i] * terms[table.terms[i]];
    out[oc] = roundHalfUp(Math.exp(lp) / (1 + Math.exp(lp)), 3);
  }
  return out;
}

export function preventApplicable(age) {
  if (age < 30 || age > 79) return { ok: false, reason: 'PREVENT ist für 30–79 Jahre validiert.' };
  return { ok: true };
}

export { OUTCOMES, buildTerms };
