/**
 * SCORE2 / SCORE2-OP
 * SCORE2 working group, Lancet 2021; 397: 1998–2007 (Suppl. methods).
 * SCORE2-OP working group, Eur Heart J 2021; 42: 2439–2454.
 * Kalibrierung nach ESC-Risikoregion. Deutschland = Moderate.
 * SCORE2 ist für Menschen ohne Diabetes validiert (40–69 J.); ab 70 SCORE2-OP.
 */

const SCALES = {
  Low: {
    young: { male: [-0.5699, 0.7476], female: [-0.7380, 0.7019] },
    old: { male: [-0.34, 1.19], female: [-0.52, 1.01] },
  },
  Moderate: {
    young: { male: [-0.1565, 0.8009], female: [-0.3143, 0.7701] },
    old: { male: [0.01, 1.25], female: [-0.1, 1.1] },
  },
  High: {
    young: { male: [0.3207, 0.9360], female: [0.5710, 0.9369] },
    old: { male: [0.08, 1.15], female: [0.38, 1.09] },
  },
  'Very high': {
    young: { male: [0.5836, 0.8294], female: [0.9412, 0.8329] },
    old: { male: [0.05, 0.7], female: [0.38, 0.69] },
  },
};

function calibrate(uncal, scale1, scale2) {
  return 1 - Math.exp(-Math.exp(scale1 + scale2 * Math.log(-Math.log(1 - uncal))));
}

function classify(age, percent) {
  if (age < 50) {
    if (percent < 2.5) return 'Low risk';
    if (percent < 7.5) return 'Moderate risk';
    return 'High risk';
  }
  if (age < 70) {
    if (percent < 5) return 'Low risk';
    if (percent < 10) return 'Moderate risk';
    return 'High risk';
  }
  if (percent < 7.5) return 'Low risk';
  if (percent < 15) return 'Moderate risk';
  return 'High risk';
}

function linearMaleYoung({ age, smoker, sbp, diabetes, tc, hdl }) {
  const a = (age - 60) / 5;
  return (
    0.3742 * a +
    0.6012 * smoker +
    0.2777 * (sbp - 120) / 20 +
    0.6457 * diabetes +
    0.1458 * (tc - 6) +
    -0.2698 * (hdl - 1.3) / 0.5 +
    -0.0755 * a * smoker +
    -0.0255 * a * (sbp - 120) / 20 +
    -0.0281 * a * (tc - 6) +
    0.0426 * a * (hdl - 1.3) / 0.5 +
    -0.0983 * a * diabetes
  );
}

function linearFemaleYoung({ age, smoker, sbp, diabetes, tc, hdl }) {
  const a = (age - 60) / 5;
  return (
    0.4648 * a +
    0.7744 * smoker +
    0.3131 * (sbp - 120) / 20 +
    0.8096 * diabetes +
    0.1002 * (tc - 6) +
    -0.2606 * (hdl - 1.3) / 0.5 +
    -0.1088 * a * smoker +
    -0.0277 * a * (sbp - 120) / 20 +
    -0.0226 * a * (tc - 6) +
    0.0613 * a * (hdl - 1.3) / 0.5 +
    -0.1272 * a * diabetes
  );
}

function linearMaleOp({ age, smoker, sbp, diabetes, tc, hdl }) {
  const a = age - 73;
  return (
    0.0634 * a +
    0.4245 * diabetes +
    0.3524 * smoker +
    0.0094 * (sbp - 150) +
    0.0850 * (tc - 6) +
    -0.3564 * (hdl - 1.4) +
    -0.0174 * a * diabetes +
    -0.0247 * a * smoker +
    -0.0005 * a * (sbp - 150) +
    0.0073 * a * (tc - 6) +
    0.0091 * a * (hdl - 1.4)
  );
}

function linearFemaleOp({ age, smoker, sbp, diabetes, tc, hdl }) {
  const a = age - 73;
  return (
    0.0789 * a +
    0.6010 * diabetes +
    0.4921 * smoker +
    0.0102 * (sbp - 150) +
    0.0605 * (tc - 6) +
    -0.3040 * (hdl - 1.4) +
    -0.0107 * a * diabetes +
    -0.0255 * a * smoker +
    -0.0004 * a * (sbp - 150) +
    -0.0009 * a * (tc - 6) +
    0.0154 * a * (hdl - 1.4)
  );
}

/**
 * @param {{region:string, age:number, sex:'male'|'female', smoker:0|1, sbp:number, diabetes:0|1, tc:number, hdl:number}} p
 * tc, hdl in mmol/L
 */
export function score2(p) {
  const region = p.region;
  const sex = p.sex;
  const age = p.age;
  if (!SCALES[region]) throw new Error('Unbekannte SCORE2-Region: ' + region);
  const old = age >= 70;
  const [scale1, scale2] = SCALES[region][old ? 'old' : 'young'][sex];
  let uncal;
  let model;
  if (!old) {
    model = 'SCORE2';
    const lp = sex === 'male' ? linearMaleYoung(p) : linearFemaleYoung(p);
    const baseline = sex === 'male' ? 0.9605 : 0.9776;
    uncal = 1 - Math.pow(baseline, Math.exp(lp));
  } else {
    model = 'SCORE2-OP';
    const lp = sex === 'male' ? linearMaleOp(p) : linearFemaleOp(p);
    const mean = sex === 'male' ? 0.0929 : 0.229;
    const baseline = sex === 'male' ? 0.7576 : 0.8082;
    uncal = 1 - Math.pow(baseline, Math.exp(lp - mean));
  }
  const cal = calibrate(uncal, scale1, scale2);
  const percent = Math.round(cal * 1000) / 10; // 1 Nachkommastelle wie R round(..., 1)
  return {
    percent,
    classification: classify(age, percent),
    model,
    uncalibrated: uncal,
    calibrated: cal,
  };
}

export function score2Applicable(age) {
  if (age < 40) return { ok: false, reason: 'SCORE2 ist ab 40 Jahren kalibriert.' };
  if (age > 89) return { ok: false, reason: 'SCORE2-OP ist bis 89 Jahre kalibriert.' };
  return { ok: true };
}
