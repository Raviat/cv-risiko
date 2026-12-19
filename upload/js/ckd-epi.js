/**
 * CKD-EPI creatinine 2021, ohne Race-Faktor.
 * Inker et al. NEJM 2021; 385: 1737-1749.
 * Scr in mg/dL.
 */
export function ckdEpi2021({ scrMgdl, age, sex }) {
  if (!scrMgdl || !age || !sex) return null;
  const female = sex === 'female' || sex === 'f';
  const kappa = female ? 0.7 : 0.9;
  const alpha = female ? -0.241 : -0.302;
  const min = Math.min(scrMgdl / kappa, 1);
  const max = Math.max(scrMgdl / kappa, 1);
  let gfr = 142 * Math.pow(min, alpha) * Math.pow(max, -1.200) * Math.pow(0.9938, age);
  if (female) gfr *= 1.012;
  return gfr;
}

export function scrMgdlFromUmol(umol) {
  return umol / 88.4;
}
