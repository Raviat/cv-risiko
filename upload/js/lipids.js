/** Umrechnungen und LDL-Schätzungen. Cholesterol: 1 mmol/L = 38.67 mg/dL. TG: 1 mmol/L = 88.57 mg/dL. */

export const CHOL_MGDL_PER_MMOL = 38.67;
export const TG_MGDL_PER_MMOL = 88.57;

export function mmolCholFromMgdl(mgdl) {
  return mgdl / CHOL_MGDL_PER_MMOL;
}
export function mgdlCholFromMmol(mmol) {
  return mmol * CHOL_MGDL_PER_MMOL;
}
export function mmolTgFromMgdl(mgdl) {
  return mgdl / TG_MGDL_PER_MMOL;
}
export function mgdlTgFromMmol(mmol) {
  return mmol * TG_MGDL_PER_MMOL;
}

/** Friedewald: LDL = TC − HDL − TG/5, alle mg/dL. Ungültig bei TG ≥ 400 mg/dL. */
export function friedewaldMgdl(tc, hdl, tg) {
  if (tc == null || hdl == null || tg == null) return null;
  if (tg >= 400) return null;
  return tc - hdl - tg / 5;
}

/**
 * Sampson/NIH (JAMA Cardiol 2020): gültig bis TG ~800 mg/dL.
 * LDL = TC/0.948 − HDL/0.971 − (TG/8.56 + TG×nonHDL/2140 − TG²/16100) − 9.44
 */
export function sampsonMgdl(tc, hdl, tg) {
  if (tc == null || hdl == null || tg == null) return null;
  const nonhdl = tc - hdl;
  return tc / 0.948 - hdl / 0.971 - (tg / 8.56 + (tg * nonhdl) / 2140 - (tg * tg) / 16100) - 9.44;
}

export function nonHdl(tc, hdl) {
  if (tc == null || hdl == null) return null;
  return tc - hdl;
}

/** Lp(a) grob: 1 mg/dL ≈ 2.5 nmol/L (Assay-abhängig, nur Schwellenvergleich). */
export function lpaMgdlFromNmol(nmol) {
  return nmol / 2.5;
}
export function lpaNmolFromMgdl(mgdl) {
  return mgdl * 2.5;
}

export function bmiFrom(heightCm, weightKg) {
  if (!heightCm || !weightKg) return null;
  const m = heightCm / 100;
  return weightKg / (m * m);
}
