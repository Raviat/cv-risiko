/**
 * ESC/EAS 2019 Dyslipidämie + 2025 Focused Update, ESC 2021 CVD Prevention.
 * ACC/AHA 2018 Cholesterol + 2026 Dyslipidemia (PREVENT, Lp(a), CAC) wo belegt.
 * Alles Vorschlag für das Arztgespräch, keine Therapie.
 */

export const LEVELS = ['niedrig', 'maessig', 'hoch', 'sehr_hoch'];

const LEVEL_RANK = { niedrig: 0, maessig: 1, hoch: 2, sehr_hoch: 3 };

export function maxLevel(a, b) {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

/** SCORE2-Klassifikation (engl. Labels aus dem Paper) → ESC-Stufe. */
export function score2ToLevel(classification) {
  if (classification === 'High risk') return 'hoch';
  if (classification === 'Moderate risk') return 'maessig';
  if (classification === 'Low risk') return 'niedrig';
  return 'unbekannt';
}

/**
 * Klinische Hochstufung unabhängig vom Score (ESC 2019 Tabelle 4 / ESC 2021).
 */
export function classifyEscRisk(p) {
  const reasons = [];
  let level = 'niedrig';

  if (p.ascvd) {
    level = 'sehr_hoch';
    reasons.push('Dokumentierte ASCVD (ESC: sehr hohes Risiko).');
  }
  if (p.egfr != null && p.egfr < 30) {
    level = maxLevel(level, 'sehr_hoch');
    reasons.push('eGFR < 30 mL/min/1,73 m² (CKD G4–G5).');
  } else if (p.egfr != null && p.egfr < 60) {
    level = maxLevel(level, 'hoch');
    reasons.push('eGFR 30–59 mL/min/1,73 m² (CKD G3).');
  }
  if (p.fh && p.ascvd) {
    level = maxLevel(level, 'sehr_hoch');
    reasons.push('Familiäre Hypercholesterinämie plus ASCVD.');
  } else if (p.fh) {
    level = maxLevel(level, 'hoch');
    reasons.push('Familiäre Hypercholesterinämie ohne ASCVD.');
  }
  if (p.diabetes) {
    const tod = p.albuminuria || (p.egfr != null && p.egfr < 45) || p.retinopathy;
    if (tod || p.ascvd) {
      level = maxLevel(level, 'sehr_hoch');
      reasons.push('Diabetes mit Endorganschaden oder ASCVD.');
    } else {
      level = maxLevel(level, 'hoch');
      reasons.push('Diabetes mellitus (ESC: mindestens hohes Risiko; SCORE2 ist dafür nicht validiert).');
    }
  }
  if (p.ldlMmol != null && p.ldlMmol >= 4.9) {
    level = maxLevel(level, 'hoch');
    reasons.push('LDL-C ≥ 4,9 mmol/L (190 mg/dL), einzelner stark erhöhter Risikofaktor.');
  }
  if (p.sbp != null && p.sbp >= 180) {
    level = maxLevel(level, 'hoch');
    reasons.push('Systolischer Blutdruck ≥ 180 mmHg.');
  }
  if (p.score2Percent != null && p.score2Class) {
    const fromScore = score2ToLevel(p.score2Class);
    if (fromScore !== 'unbekannt') {
      level = maxLevel(level, fromScore);
      reasons.push(`SCORE2/OP: ${p.score2Percent} % → ${p.score2Class}.`);
    }
  }
  return { level, reasons };
}

/** ESC 2019 Tab. 7 / Fig. 3 Zielwerte. */
export function lipidTargetsEsc(level) {
  const map = {
    sehr_hoch: { ldlMmol: 1.4, ldlMgdl: 55, nonHdlMmol: 2.2, nonHdlMgdl: 85, apoB: 65, pct: 50, note: 'LDL < 1,4 mmol/L (55 mg/dL) und ≥ 50 % Senkung. Bei Zweitereignis binnen 2 Jahren: < 1,0 mmol/L (40 mg/dL).' },
    hoch: { ldlMmol: 1.8, ldlMgdl: 70, nonHdlMmol: 2.6, nonHdlMgdl: 100, apoB: 80, pct: 50, note: 'LDL < 1,8 mmol/L (70 mg/dL) und ≥ 50 % Senkung.' },
    maessig: { ldlMmol: 2.6, ldlMgdl: 100, nonHdlMmol: 3.4, nonHdlMgdl: 130, apoB: 100, pct: null, note: 'LDL < 2,6 mmol/L (100 mg/dL).' },
    niedrig: { ldlMmol: 3.0, ldlMgdl: 116, nonHdlMmol: 3.8, nonHdlMgdl: 145, apoB: null, pct: null, note: 'LDL < 3,0 mmol/L (116 mg/dL).' },
  };
  return { ...(map[level] || map.maessig) };
}

/** Erwartete LDL-Senkung, ESC 2019 Figure 3 (Mittelwerte). */
export const LDL_REDUCTION = {
  moderate_statin: 0.30,
  high_statin: 0.50,
  high_statin_ezetimibe: 0.65,
  pcsk9: 0.60,
  pcsk9_high_statin: 0.75,
  pcsk9_high_statin_ezetimibe: 0.85,
  ezetimibe_add: 0.20,
  bempedoic_add: 0.18,
};

export const STATIN_DOSES = {
  high: [
    { name: 'Atorvastatin', dose: '40–80 mg 1× täglich', ldl: '≈ 47–52 % (Cochrane 2015: 40 mg −47,4 %, 80 mg −51,7 %)' },
    { name: 'Rosuvastatin', dose: '20–40 mg 1× täglich', ldl: '≈ 50 % (ESC high-intensity)' },
  ],
  moderate: [
    { name: 'Atorvastatin', dose: '10–20 mg 1× täglich', ldl: '≈ 37–42 % (Cochrane 2015)' },
    { name: 'Rosuvastatin', dose: '5–10 mg 1× täglich', ldl: '≈ 30–50 % (ESC moderate-intensity)' },
    { name: 'Simvastatin', dose: '20–40 mg 1× täglich', ldl: 'moderate Intensität; 80 mg nicht neu ansetzen (Myopathie)' },
  ],
};

function expectedLdl(current, reduction) {
  if (current == null) return null;
  return current * (1 - reduction);
}

export function riskEnhancers(p) {
  const out = [];
  const lpaNmol = p.lpaNmol;
  const lpaMgdl = p.lpaMgdl;
  if ((lpaNmol != null && lpaNmol >= 125) || (lpaMgdl != null && lpaMgdl >= 50)) {
    out.push({
      id: 'lpa',
      title: 'Lp(a) erhöht',
      text: 'ACC/AHA 2026: Lp(a) ≥ 125 nmol/L als Risk-Enhancer. ESC/EAS 2025: > 50 mg/dL bzw. > 105 nmol/L. Keine zugelassene Lp(a)-spezifische Therapie im Routineeinsatz; intensivere LDL-Senkung und Familienscreening sind sinnvoll.',
    });
  } else if ((lpaNmol != null && lpaNmol >= 105) || (lpaMgdl != null && lpaMgdl >= 50)) {
    out.push({
      id: 'lpa',
      title: 'Lp(a) grenzwertig/erhöht (ESC)',
      text: 'ESC/EAS 2025 nennt > 50 mg/dL (> 105 nmol/L). Unter der ACC/AHA-Schwelle von 125 nmol/L, aber bereits ein Verstärker – im Arztgespräch ansprechen.',
    });
  }
  if (p.hsCrp != null && p.hsCrp > 2) {
    out.push({
      id: 'hscrp',
      title: 'hs-CRP > 2 mg/L',
      text: 'Persistierend erhöhtes hs-CRP ist in ESC/EAS 2025 ein Entzündungsmarker / Risk-Enhancer. Lebensstil prüfen; medikamentöse Konsequenzen nur mit der Ärztin/dem Arzt.',
    });
  }
  if (p.familyPremature) {
    out.push({
      id: 'fhx',
      title: 'Familiäre Vorbelastung',
      text: 'Vorzeitige CVD bei Verwandten 1. Grades (Männer < 55, Frauen < 60 Jahre) ist ein Risk-Enhancer.',
    });
  }
  if (p.cac != null && p.cac >= 300) {
    out.push({
      id: 'cac',
      title: 'CAC ≥ 300',
      text: 'Aus Zusammenfassungen der ACC/AHA-2026-Leitlinie: CAC ≥ 300 stützt ein LDL-Ziel < 55 mg/dL (1,4 mmol/L). Die Bildgebung ersetzt keine klinische Beurteilung.',
    });
  } else if (p.cac != null && p.cac >= 100) {
    out.push({
      id: 'cac',
      title: 'CAC ≥ 100',
      text: 'CAC ≥ 100 stützt intensivere LDL-Senkung (in 2026-Zusammenfassungen Ziel < 70 mg/dL). CAC = 0 kann bei ausgewählten Personen eine Statinpause stützen, nicht bei Diabetes, FH oder LDL sehr hoch.',
    });
  } else if (p.cac === 0) {
    out.push({
      id: 'cac0',
      title: 'CAC = 0',
      text: 'Bei ausgewählten Personen ohne Diabetes/FH kann CAC 0 das 10-Jahres-Risiko nach unten korrigieren. Kein Freibrief bei sehr hohem LDL oder familiärer Hypercholesterinämie.',
    });
  }
  if (p.apoB != null && p.ldlMgdl != null) {
    const apoExpected = p.ldlMgdl * 0.9;
    if (p.apoB > apoExpected + 10) {
      out.push({
        id: 'apob',
        title: 'ApoB-Diskordanz',
        text: 'ApoB liegt höher als zum LDL passend. ESC: ApoB darf zur Risikoabschätzung genutzt werden, besonders bei Hypertriglyzeridämie.',
      });
    }
  }
  if (p.southAsian) {
    out.push({ id: 'eth', title: 'Ethnizität', text: 'Südasiatische Herkunft gilt in ACC/ESC als Risk-Enhancer.' });
  }
  if (p.bmi != null && p.bmi >= 30) {
    out.push({ id: 'bmi', title: 'Adipositas', text: `BMI ${p.bmi.toFixed(1)} kg/m². Gewichtsreduktion senkt TG und verbessert Insulinsensitivität (ESC Tabelle 8).` });
  }
  return out;
}

/**
 * Medikationsvorschlag für das Arztgespräch.
 * Intensität nach ESC Fig. 3, Dosen nach ACC/AHA 2018 Cholesterol Guideline / Cochrane Atorvastatin.
 */
export function medicationPlan(p) {
  const target = lipidTargetsEsc(p.level);
  const ldl = p.ldlMmol;
  const steps = [];
  const atGoal = ldl != null && ldl < target.ldlMmol && (target.pct == null || p.onHighIntensity);
  const intolerant = !!p.statinIntolerant;
  const onStatin = !!p.onStatin;
  const onHigh = !!p.onHighIntensity;
  const onEzetimibe = !!p.onEzetimibe;
  const onPcsk9 = !!p.onPcsk9;
  const onBempedoic = !!p.onBempedoic;
  const need = ldl != null ? ldl - target.ldlMmol : null;
  const needPct = ldl != null && ldl > 0 ? Math.max(0, (1 - target.ldlMmol / ldl) * 100) : null;

  if (p.level === 'niedrig' && (ldl == null || ldl < 3.0)) {
    steps.push({
      title: 'Keine Lipidsenker erster Wahl',
      text: 'Bei niedrigem Risiko und LDL unter 3,0 mmol/L steht der Lebensstil im Vordergrund. Entscheidung immer klinisch.',
    });
  } else if (!intolerant && !onStatin) {
    const intensity = (p.level === 'hoch' || p.level === 'sehr_hoch') ? 'high' : 'moderate';
    const label = intensity === 'high' ? 'hochintensiv' : 'moderat intensiv';
    steps.push({
      title: `Statin ${label} erwägen`,
      text: intensity === 'high'
        ? 'ESC: bei hohem/sehr hohem Risiko hochintensives Statin, sofern verträglich. Typische Startdosen: Atorvastatin 40–80 mg oder Rosuvastatin 20–40 mg 1× täglich.'
        : 'Bei mäßigem Risiko oft moderates Statin: Atorvastatin 10–20 mg oder Rosuvastatin 5–10 mg 1× täglich.',
      options: STATIN_DOSES[intensity],
      expected: ldl != null ? `Erwartetes LDL ≈ ${expectedLdl(ldl, intensity === 'high' ? 0.50 : 0.30)?.toFixed(2)} mmol/L (ESC-Mittelwert).` : null,
    });
  } else if (!intolerant && onStatin && !onHigh && (p.level === 'hoch' || p.level === 'sehr_hoch')) {
    steps.push({
      title: 'Auf hochintensives Statin steigern',
      text: 'Wenn das Ziel mit moderater Dosis nicht erreicht wird: Atorvastatin 40–80 mg oder Rosuvastatin 20–40 mg, sofern keine Unverträglichkeit.',
      options: STATIN_DOSES.high,
    });
  }

  if (intolerant) {
    steps.push({
      title: 'Statin-Unverträglichkeit',
      text: 'Zuerst andere Statin-Substanz, niedrigere Dosis oder alternate-day (off-label) prüfen. ESC 2025: Bempedoinsäure, wenn Statin nicht möglich oder Ziel verfehlt. Ezetimib 10 mg 1× täglich kombinieren.',
    });
  }

  const gapAfterStatin = ldl != null ? expectedLdl(ldl, onHigh || p.level === 'hoch' || p.level === 'sehr_hoch' ? 0.50 : 0.30) : null;
  const stillAbove = (x) => x != null && x >= target.ldlMmol;

  if (!onEzetimibe && (p.level === 'hoch' || p.level === 'sehr_hoch' || stillAbove(gapAfterStatin))) {
    steps.push({
      title: 'Ezetimib 10 mg 1× täglich',
      text: 'ESC 2019: Monotherapie −15 bis −22 % LDL; additiv zu Statin ca. −21 bis −27 %. Kombination hochintensives Statin + Ezetimib ≈ −65 % (Fig. 3).',
      expected: ldl != null ? `Mit hochintensivem Statin + Ezetimib ≈ ${expectedLdl(ldl, 0.65)?.toFixed(2)} mmol/L.` : null,
    });
  }

  if (!onBempedoic && (intolerant || (p.level === 'hoch' || p.level === 'sehr_hoch'))) {
    steps.push({
      title: 'Bempedoinsäure 180 mg 1× täglich',
      text: 'ESC/EAS 2025 Focused Update: Option wenn Ziel unter Statin ± Ezetimib nicht erreicht oder Statin nicht möglich. CLEAR Outcomes: kardiovaskulärer Nutzen. Fixkombination mit Ezetimib senkt LDL stärker als jede Substanz allein (Gründungstudien ca. 38 % ohne Statin).',
    });
  }

  if (!onPcsk9 && p.level === 'sehr_hoch') {
    steps.push({
      title: 'PCSK9-Hemmer (wenn Ziel weiter verfehlt)',
      text: 'Evolocumab 140 mg s.c. alle 2 Wochen oder 420 mg monatlich; Alirocumab 75–150 mg s.c. alle 2 Wochen. ESC Fig. 3: PCSK9 ≈ −60 %, plus hochintensives Statin ≈ −75 %, plus Ezetimib ≈ −85 %. Inclisiran 284 mg s.c. Monat 0, 3, dann alle 6 Monate (ORION-10/11 ≈ −50 % LDL). ESC 2025: Langzeit-Morbiditäts-/Mortalitätsdaten für Inclisiran noch ausstehend – nicht allein wegen CV-Risikoreduktion empfehlen, bis Outcome-Studien vorliegen.',
      expected: ldl != null ? `Triple (Statin+Ezetimib+PCSK9) ≈ ${expectedLdl(ldl, 0.85)?.toFixed(2)} mmol/L.` : null,
    });
  }

  if (p.tgMmol != null && p.tgMmol >= 5.6) {
    steps.push({
      title: 'Sehr hohe Triglyzeride',
      text: 'Bei TG ≳ 5,6 mmol/L (500 mg/dL) Pankreatitisrisiko: Alkohol stoppen, Zucker/Fruktose reduzieren, Arztgespräch zu Fibrate / hochdosierten Omega-3 (Icosapent-Ethyl nur bei den zugelassenen Indikationen, REDUCE-IT).',
    });
  } else if (p.tgMmol != null && p.tgMmol >= 2.3) {
    steps.push({
      title: 'Mäßig hohe Triglyzeride',
      text: 'Gewicht, Alkohol, Kohlenhydrate, körperliche Aktivität. Statin bleibt Basis bei erhöhtem CV-Risiko; Icosapent-Ethyl nur nach Leitlinie/Zulassung.',
    });
  }

  return { target, need, needPct, atGoal, steps };
}

export function lifestyleTips(p) {
  const tips = [];
  if (p.smoker) {
    tips.push({ prio: 1, title: 'Rauchen beenden', text: 'Der stärkste veränderbare Faktor. SCORE2 gewichtet Rauchen hoch; nach dem Aufhören fällt das Risiko über Jahre. Angebot: Hausarzt, Raucherberatung, NRT/Vareniclin.' });
  }
  tips.push({
    prio: 2,
    title: 'Ernährung (ESC Tab. 8–9)',
    text: 'Gesättigte Fette ersetzen durch ungesättigte; Transfette meiden; 25–40 g Ballaststoffe/Tag davon 7–13 g löslich (Hafer, Gerste, Hülsenfrüchte). Mittelmeermuster. Cholesterin in der Nahrung hat kleineren Effekt als gesättigte Fette.',
  });
  if (p.bmi != null && p.bmi >= 25) {
    tips.push({
      prio: 2,
      title: 'Gewicht',
      text: 'Gewichtsreduktion senkt LDL/TG (ESC: Größenordnung 5–10 % auf Lipide). Ziel BMI < 25, wo sinnvoll und nachhaltig.',
    });
  }
  tips.push({
    prio: 3,
    title: 'Bewegung',
    text: '≥ 150 min/Woche moderate Ausdauer plus 2× Kraft. ESC: Bewegung senkt TG stärker als LDL, hebt HDL.',
  });
  if (p.sbp != null && p.sbp >= 130) {
    tips.push({
      prio: 2,
      title: 'Blutdruck',
      text: `Aktuell ${p.sbp} mmHg systolisch. Salzreduktion, Gewicht, Ausdauer; medikamentöse Einstellung mit der Hausarztpraxis. SCORE2 und PREVENT sind stark blutdruckabhängig.`,
    });
  }
  tips.push({
    prio: 4,
    title: 'Pflanzliche Sterole als Lebensmittel, nicht als Pillen',
    text: '2 g Phytosterole/Stanole in angereicherten Lebensmitteln können LDL um 7–10 % senken (ESC 2019). ESC/EAS 2025: Nahrungsergänzungsmittel/Vitamine in Tablettenform ohne belegte relevante LDL-Senkung und Sicherheit nicht empfehlen (Klasse III). Roter Reis: nicht empfehlen (Statin-ähnlich, unkontrollierte Dosis, Kontaminanten).',
  });
  if (p.diabetes || (p.hba1c != null && p.hba1c >= 6.5)) {
    tips.push({
      prio: 1,
      title: 'Glukosestoffwechsel',
      text: 'Diabetes erhöht das Risiko unabhängig vom LDL. HbA1c-Ziel und Nierenwerte mit der behandelnden Praxis; PREVENT berücksichtigt Diabetes und HbA1c explizit.',
    });
  }
  return tips.sort((a, b) => a.prio - b.prio);
}

export function preventBand(ascvd10) {
  if (ascvd10 == null) return null;
  const pct = ascvd10 * 100;
  // 2026-Zusammenfassungen nutzen PREVENT; klassische 2019-Schwellen 5 / 7,5 / 20 bleiben als Orientierung.
  if (pct < 5) return { label: 'niedrig (< 5 %)', pct };
  if (pct < 7.5) return { label: 'grenzwertig (5–7,5 %)', pct };
  if (pct < 20) return { label: 'intermediär (7,5–20 %)', pct };
  return { label: 'hoch (≥ 20 %)', pct };
}
