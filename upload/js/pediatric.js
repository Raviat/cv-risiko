/**
 * Kindermodus (Alter < 18): keine Risikoscores, keine Medikation.
 * Quellen:
 *  - NHLBI Expert Panel 2011 (Pediatrics 128 Suppl 5, Tabelle 9-1): akzeptabel / grenzwertig / erhöht, mg/dL.
 *    Perzentile: grenzwertig ≈ 75., erhöht ≈ 95. (HDL: niedrig ≈ 10.). Screening-Alter 9–11 J.
 *  - EAS-Konsensus FH bei Kindern/Jugendlichen (Diagnosekriterien 2026, Tabelle 1; Lp(a)-Abschnitt):
 *    klinische FH bei LDL-C > 4,5 mmol/L (175 mg/dL); > 3,5 (135) bei früher Herz-Kreislauf-Erkrankung
 *    in der Familie und/oder hohem Cholesterin bei einem Elternteil; > 3,0 (115) bei Elternteil mit
 *    genetisch gesicherter FH. Genetisch gesicherte FH beim Kind = definitive FH.
 *    Lp(a) mit FH-Screening bestimmen (nicht unter 5 Jahren); ≥ 105 nmol/L (50 mg/dL) = erhöht.
 * Alle Werte hier in mg/dL (Lipide) bzw. mmol/L (FH-Schwellen, mit mg/dL-Gegenwert).
 */

export const CHILD_MAX_AGE = 17;

export function isChild(age) {
  return age != null && age >= 1 && age <= CHILD_MAX_AGE;
}

const rank = { ok: 0, border: 1, high: 2 };

/** Obere Grenzen: [grenzwertig ab, erhöht ab] in mg/dL. */
export const CHILD_CUTS = {
  tc: [170, 200],
  ldl: [110, 130],
  nonHdl: [120, 145],
  apoB: [90, 110],
};

export function tgCuts(age) {
  return age < 10 ? [75, 100] : [90, 130];
}

function upper(value, [b, h]) {
  if (value == null) return null;
  if (value >= h) return 'high';
  if (value >= b) return 'border';
  return 'ok';
}

/** HDL: > 45 akzeptabel, 40–45 grenzwertig, < 40 niedrig. */
function hdlLevel(v) {
  if (v == null) return null;
  if (v < 40) return 'high';
  if (v <= 45) return 'border';
  return 'ok';
}

/**
 * @param {object} p
 *  age, tcMg, ldlMg, hdlMg, tgMg, nonHdlMg, apoBMg, lpaHigh (bool|null),
 *  familyPremature, parentHighChol, parentFhGenetic, childFhGenetic
 */
export function assessChild(p) {
  const rows = [
    { key: 'tc', label: 'Gesamtcholesterin', value: p.tcMg, level: upper(p.tcMg, CHILD_CUTS.tc), cut: CHILD_CUTS.tc, dir: 'up' },
    { key: 'ldl', label: 'LDL-C', value: p.ldlMg, level: upper(p.ldlMg, CHILD_CUTS.ldl), cut: CHILD_CUTS.ldl, dir: 'up' },
    { key: 'nonHdl', label: 'Non-HDL-C', value: p.nonHdlMg, level: upper(p.nonHdlMg, CHILD_CUTS.nonHdl), cut: CHILD_CUTS.nonHdl, dir: 'up' },
    { key: 'hdl', label: 'HDL-C', value: p.hdlMg, level: hdlLevel(p.hdlMg), cut: [45, 40], dir: 'down' },
    { key: 'tg', label: 'Triglyzeride', value: p.tgMg, level: upper(p.tgMg, tgCuts(p.age)), cut: tgCuts(p.age), dir: 'up' },
    { key: 'apoB', label: 'ApoB', value: p.apoBMg, level: upper(p.apoBMg, CHILD_CUTS.apoB), cut: CHILD_CUTS.apoB, dir: 'up' },
  ].filter((r) => r.value != null);

  const notes = [];
  const fh = fhAssessment(p);
  const worst = rows.reduce((m, r) => Math.max(m, rank[r.level] ?? 0), 0);
  const overall = fh.status === 'definite' || fh.status === 'clinical' ? 'high'
    : (['ok', 'border', 'high'][worst] || 'ok');

  if (p.age < 2) notes.push('Unter 2 Jahren sind Lipidwerte nur nach ärztlicher Indikation sinnvoll.');
  if (p.age < 5) notes.push('Gezielte FH-Testung wird ab 5 Jahren empfohlen (früher bei Verdacht auf homozygote FH).');
  const lp = lpaAssessment(p);
  return { rows, overall, fh, lpa: lp, notes };
}

export function fhAssessment(p) {
  const ldl = p.ldlMg;
  if (p.childFhGenetic) {
    return { status: 'definite', text: 'Genetisch gesicherte FH beim Kind = definitive FH. Betreuung durch Lipidambulanz bzw. pädiatrische Lipidsprechstunde.' };
  }
  if (ldl == null) return { status: 'unknown', text: 'Ohne LDL-C (gemessen) keine FH-Einordnung möglich.' };
  const mmol = ldl / 38.67;
  const fmt = (m, mg) => `${String(m).replace('.', ',')} mmol/L (${mg} mg/dL)`;
  let thr; let why;
  if (p.parentFhGenetic) { thr = [3.0, 115]; why = 'Elternteil mit genetisch gesicherter FH'; }
  else if (p.familyPremature || p.parentHighChol) { thr = [3.5, 135]; why = 'frühe Herz-Kreislauf-Erkrankung in der Familie und/oder hohes Cholesterin bei einem Elternteil'; }
  if (thr && mmol > thr[0]) {
    return { status: 'clinical', text: `LDL-C über ${fmt(thr[0], thr[1])} bei ${why}: erfüllt das klinische FH-Kriterium (EAS 2026). Genetische Abklärung und Facharzt.` };
  }
  if (mmol > 4.5) {
    return { status: 'clinical', text: `LDL-C über ${fmt(4.5, 175)}: erfüllt das klinische FH-Kriterium (EAS 2026). Sekundäre Ursachen ausschließen, Wiederholungsmessung, Facharzt.` };
  }
  const near = thr ? `Für Ihre Angaben (${why}) liegt die Schwelle bei ${fmt(thr[0], thr[1])}; ohne Familienangaben bei ${fmt(4.5, 175)}.`
    : `Ohne Familienangaben liegt die Schwelle bei ${fmt(4.5, 175)}; mit früher Herz-Kreislauf-Erkrankung oder hohem Cholesterin bei einem Elternteil bei ${fmt(3.5, 135)}.`;
  return { status: 'none', text: `Kriterium für klinische FH nicht erreicht. ${near}` };
}

export function lpaAssessment(p) {
  if (p.lpaHigh == null) {
    return { status: 'missing', text: p.age >= 5
      ? 'Lp(a) fehlt. Laut EAS-Konsensus einmal zusammen mit dem FH-Screening bestimmen (ab 5 Jahren).'
      : 'Lp(a) wird laut EAS-Konsensus erst ab 5 Jahren bestimmt.' };
  }
  return p.lpaHigh
    ? { status: 'high', text: 'Lp(a) ≥ 105 nmol/L (50 mg/dL): erhöht. EAS empfiehlt Untersuchung der Eltern und Großeltern (Kaskadentest).' }
    : { status: 'ok', text: 'Lp(a) unter 105 nmol/L (50 mg/dL). Lp(a) ist weitgehend genetisch festgelegt, eine einmalige Messung genügt in der Regel.' };
}

export const CHILD_QUESTIONS = [
  'Ist eine Wiederholungsmessung (nüchtern, 2 Wochen bis 3 Monate später, Mittelwert) nötig?',
  'Sind sekundäre Ursachen ausgeschlossen (Schilddrüse, Leber, Niere, Medikamente, Übergewicht)?',
  'Soll bei auffälligem LDL-C eine genetische FH-Abklärung erfolgen, und wer berät dazu (Humangenetik, Lipidambulanz)?',
  'Sollen Eltern und Geschwister mitgemessen werden (Kaskadenscreening)?',
  'Ist Lp(a) gemessen, und wenn nicht, wann?',
  'Betreuung durch Kinderarzt oder pädiatrische Lipidambulanz?',
];

export const CHILD_LIFESTYLE = [
  { title: 'Ernährung', text: 'Ballaststoffreich, wenig gesättigte Fette und gesüßte Getränke, Obst/Gemüse/Vollkorn, Fisch. Ernährungsberatung bei auffälligen Werten (NHLBI 2011).' },
  { title: 'Bewegung und Gewicht', text: 'Mindestens 1 Stunde körperliche Aktivität täglich, Bildschirmzeit begrenzen, Normalgewicht anstreben (NHLBI 2011).' },
  { title: 'Rauchfrei', text: 'Kein aktives Rauchen/Vapen und kein Passivrauch.' },
];

export const CHILD_SOURCES = [
  'Expert Panel on Integrated Guidelines for Cardiovascular Health and Risk Reduction in Children and Adolescents. <em>Pediatrics</em> 2011;128(Suppl 5):S213–S256, Tab. 9-1 (Referenzwerte, mg/dL), Screening 9–11 J.',
  'EAS-Konsensus: Familial hypercholesterolaemia in children and adolescents (Wiegman et al. <em>Eur Heart J</em> 2015; Diagnosekriterien 2026 und Lp(a)-Abschnitt auf eas-society.org).',
];
