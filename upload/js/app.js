import { score2, score2Applicable } from './score2.js';
import { estimatePrevent, selectPreventModel, preventApplicable } from './prevent.js';
import {
  CHOL_MGDL_PER_MMOL, TG_MGDL_PER_MMOL, friedewaldMgdl, sampsonMgdl, bmiFrom,
  lpaNmolFromMgdl, lpaMgdlFromNmol,
} from './lipids.js';
import { ckdEpi2021 } from './ckd-epi.js';
import { isChild, assessChild, CHILD_QUESTIONS, CHILD_LIFESTYLE, CHILD_SOURCES } from './pediatric.js';
import {
  classifyEscRisk, lipidTargetsEsc, riskEnhancers, medicationPlan, lifestyleTips, preventBand,
} from './recommend.js';
import {
  UNIT_KINDS, unitDef, nextUnit, toBase, fromBase, convert, suggestUnit, parseNum, formatNum,
} from './units.js';

const STORE = 'cv-risiko-v2';
const LEGACY = 'cv-risiko-v1';
const $ = (id) => document.getElementById(id);

const NUM_FIELDS = [
  'age', 'sbp', 'height', 'weight', 'bmi', 'tc', 'hdl', 'ldl', 'tg', 'apoB', 'lpa', 'hscrp',
  'hba1c', 'glucose', 'crea', 'egfr', 'uacr', 'alt', 'ck', 'cac',
];
const CHECKS = [
  'smoker', 'bptx', 'ascvd', 'diabetes', 'fh', 'familyPremature', 'parentHighChol', 'parentFhGenetic', 'albuminuria', 'southAsian',
  'onStatin', 'onHigh', 'onEzetimibe', 'onBempedoic', 'onPcsk9', 'statinIntolerant',
];
const FIXED_RANGE = { age: [1, 100], sbp: [70, 260], bmi: [12, 80], egfr: [1, 200], cac: [0, 10000] };
const DEFAULT_UNIT = {
  tc: 'mmol', hdl: 'mmol', ldl: 'mmol', tg: 'mmol', apoB: 'mgdl', lpa: 'nmol', hscrp: 'mgl',
  hba1c: 'pct', glucose: 'mgdl', crea: 'umol', uacr: 'mgg', alt: 'ul', ck: 'ul', height: 'cm', weight: 'kg',
};

const units = {};

/* ---------- Feldzugriff ---------- */

const kindOf = (id) => $(id)?.dataset.kind || null;
const unitOf = (id) => units[id] || DEFAULT_UNIT[id];
const raw = (id) => parseNum($(id)?.value);

function base(id) {
  const el = $(id);
  const x = raw(id);
  if (x == null) return null;
  const k = kindOf(id);
  if (!k) return x;
  const b = el.dataset.base;
  if (b !== undefined && b !== '' && Number.isFinite(Number(b))) return Number(b);
  return toBase(k, x, unitOf(id));
}

function syncBase(id) {
  const el = $(id);
  const k = kindOf(id);
  if (!k) return;
  const x = raw(id);
  el.dataset.base = x == null ? '' : String(toBase(k, x, unitOf(id)));
}

function setVal(id, value, unit) {
  if (unit) units[id] = unit;
  $(id).value = value == null ? '' : String(value).replace('.', ',');
  syncBase(id);
  setUnitLabel(id);
  refreshHint(id);
}

function unitButton(id) { return document.querySelector(`button.u[data-for="${id}"]`); }

function setUnitLabel(id) {
  const b = unitButton(id);
  if (b) b.textContent = unitDef(kindOf(id), unitOf(id)).label;
}

/* ---------- Hinweise unter den Feldern ---------- */

function setHint(id, text, cls = '') {
  const h = document.querySelector(`[data-hint="${id}"]`);
  if (!h) return;
  h.textContent = text || '';
  h.className = 'hint' + (cls ? ' ' + cls : '');
}

function equivText(id) {
  const k = kindOf(id);
  const b = base(id);
  if (!k || b == null) return '';
  return UNIT_KINDS[k].units
    .filter((u) => u.id !== unitOf(id))
    .map((u) => `≙ ${formatNum(fromBase(k, b, u.id), u.dec)} ${u.label}`)
    .join(' · ');
}

function refreshHint(id, note) {
  const el = $(id);
  if (!el) return;
  const x = raw(id);
  if (el.value.trim() && x == null) { setHint(id, 'Keine gültige Zahl', 'warn'); return; }
  if (x == null) { setHint(id, derivedHint(id) || ''); return; }
  const k = kindOf(id);
  if (k) {
    const u = unitDef(k, unitOf(id));
    if (x < u.range[0] || x > u.range[1]) {
      setHint(id, `Ungewöhnlich für ${u.label} – Einheit prüfen`, 'warn');
      return;
    }
    let t = equivText(id);
    if (id === 'crea') {
      const g = egfrFromCrea();
      if (g != null) t += ` · eGFR ${formatNum(g, 0)}`;
    }
    setHint(id, note ? `${note} · ${t}` : t, note ? 'info' : '');
    return;
  }
  const r = FIXED_RANGE[id];
  if (r && (x < r[0] || x > r[1])) { setHint(id, 'Ungewöhnlicher Wert – bitte prüfen', 'warn'); return; }
  setHint(id, '');
}

function derivedHint(id) {
  if (id === 'bmi') {
    const b = bmiFrom(base('height'), base('weight'));
    return b ? `Aus Größe/Gewicht: ${formatNum(b, 1)}` : '';
  }
  if (id === 'egfr') {
    const g = egfrFromCrea();
    return g != null ? `Aus Kreatinin: ${formatNum(g, 0)}` : '';
  }
  if (id === 'ldl') {
    const est = estimateLdlMg();
    return est ? `Geschätzt: ${formatNum(est.mg / CHOL_MGDL_PER_MMOL, 2)} mmol/L · ${formatNum(est.mg, 0)} mg/dL` : '';
  }
  return '';
}

function refreshDerived() {
  for (const id of ['bmi', 'egfr', 'ldl', 'crea']) refreshHint(id);
}

function egfrFromCrea() {
  const scr = base('crea');
  const age = raw('age');
  if (scr == null || !age) return null;
  return ckdEpi2021({ scrMgdl: scr, age, sex: sexValue() });
}

function estimateLdlMg() {
  const tc = base('tc'); const hdl = base('hdl'); const tg = base('tg');
  if (tc == null || hdl == null || tg == null) return null;
  const tcMg = tc * CHOL_MGDL_PER_MMOL; const hdlMg = hdl * CHOL_MGDL_PER_MMOL; const tgMg = tg * TG_MGDL_PER_MMOL;
  const s = sampsonMgdl(tcMg, hdlMg, tgMg);
  if (s != null) return { mg: s, source: 'Sampson/NIH' };
  const f = friedewaldMgdl(tcMg, hdlMg, tgMg);
  return f != null ? { mg: f, source: 'Friedewald' } : null;
}

/* ---------- Einheiten: antippen = umrechnen, falsche Einheit erkennen ---------- */

function toggleUnit(id) {
  const k = kindOf(id);
  const from = unitOf(id);
  const to = nextUnit(k, from);
  const b = base(id);
  units[id] = to;
  if (b != null) {
    $(id).value = formatNum(fromBase(k, b, to), unitDef(k, to).dec);
    $(id).dataset.base = String(b);
  }
  setUnitLabel(id);
  pulse(unitButton(id));
  refreshHint(id);
  refreshDerived();
  save();
}

function autoDetect(id) {
  const k = kindOf(id);
  if (!k) return;
  const x = raw(id);
  const s = suggestUnit(k, x, unitOf(id));
  if (!s) return;
  units[id] = s;
  syncBase(id);
  setUnitLabel(id);
  pulse(unitButton(id));
  refreshHint(id, `Als ${unitDef(k, s).label} erkannt`);
}

function pulse(el) {
  if (!el) return;
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

/* ---------- Abschnitte ---------- */

function updateCounts() {
  document.querySelectorAll('details.sec').forEach((d) => {
    let n = 0;
    d.querySelectorAll('input').forEach((i) => {
      if (i.type === 'checkbox') { if (i.checked) n++; } else if (i.type !== 'radio' && i.value.trim()) n++;
    });
    const c = d.querySelector('.cnt');
    if (c) c.textContent = n ? String(n) : '';
  });
}

function openFor(id) {
  const d = $(id)?.closest('details');
  if (d) d.open = true;
}

/* ---------- Eingaben sammeln (alles in Basiseinheiten) ---------- */

function sexValue() {
  return document.querySelector('input[name="sex"]:checked')?.value === 'female' ? 'female' : 'male';
}

function collect() {
  const sex = sexValue();
  const age = raw('age');
  const bmi = raw('bmi') || bmiFrom(base('height'), base('weight'));
  const tc = base('tc'); const hdl = base('hdl'); const ldlIn = base('ldl'); const tg = base('tg');
  const tcMg = tc != null ? tc * CHOL_MGDL_PER_MMOL : null;
  const hdlMg = hdl != null ? hdl * CHOL_MGDL_PER_MMOL : null;
  let ldlMg = ldlIn != null ? ldlIn * CHOL_MGDL_PER_MMOL : null;
  let ldlSource = ldlIn != null ? 'gemessen' : null;
  if (ldlMg == null) {
    const est = estimateLdlMg();
    if (est) { ldlMg = est.mg; ldlSource = est.source; }
  }
  const ldlMmol = ldlMg != null ? ldlMg / CHOL_MGDL_PER_MMOL : null;
  const egfr = raw('egfr') ?? egfrFromCrea();
  const lpaRaw = raw('lpa');
  let lpaNmol = null; let lpaMgdl = null;
  if (lpaRaw != null) {
    if (unitOf('lpa') === 'mgdl') { lpaMgdl = lpaRaw; lpaNmol = lpaNmolFromMgdl(lpaRaw); } else { lpaNmol = lpaRaw; lpaMgdl = lpaMgdlFromNmol(lpaRaw); }
  }
  const chk = (id) => !!$(id)?.checked;
  const diabetes = chk('diabetes');
  return {
    age, sex, smoker: chk('smoker') ? 1 : 0, sbp: raw('sbp'), diabetes: diabetes ? 1 : 0, diabetesFlag: diabetes,
    tc, hdl, tg, tgMmol: tg, ldlMmol, ldlMgdl: ldlMg, ldlSource,
    nonHdlMmol: tc != null && hdl != null ? tc - hdl : null,
    apoB: base('apoB'), lpaNmol, lpaMgdl,
    hsCrp: base('hscrp'), hba1c: base('hba1c'), glucose: base('glucose'),
    egfr, uacr: base('uacr'), alt: base('alt'), ck: base('ck'), cac: raw('cac'), bmi,
    ascvd: chk('ascvd'), fh: chk('fh'), familyPremature: chk('familyPremature'),
    albuminuria: chk('albuminuria'), southAsian: chk('southAsian'), bp_tx: chk('bptx'),
    onStatin: chk('onStatin'), onHighIntensity: chk('onHigh'), onEzetimibe: chk('onEzetimibe'),
    onBempedoic: chk('onBempedoic'), onPcsk9: chk('onPcsk9'), statinIntolerant: chk('statinIntolerant'),
    parentHighChol: chk('parentHighChol'), parentFhGenetic: chk('parentFhGenetic'),
    region: $('region').value || 'Moderate', tcMg, hdlMg,
  };
}

/* ---------- Ausgabe ---------- */

const LEVEL_DE = { niedrig: 'Niedrig', maessig: 'Mäßig', hoch: 'Hoch', sehr_hoch: 'Sehr hoch', unbekannt: 'Unbekannt' };
const S2_DE = { 'Low risk': 'niedrig', 'Moderate risk': 'mäßig', 'High risk': 'hoch' };

function pct(x, d = 1) {
  if (x == null || Number.isNaN(x)) return '–';
  return (x * 100).toFixed(d).replace('.', ',') + ' %';
}
function n1(x, d = 2) {
  if (x == null || Number.isNaN(x)) return '–';
  return Number(x).toFixed(d).replace('.', ',');
}
function deReason(r) {
  return r.replace(/(\d)\.(\d)/g, '$1,$2').replace(/Low risk|Moderate risk|High risk/g, (m) => S2_DE[m]);
}
function acc(title, body, count = '') {
  return `<details class="acc"><summary>${title}${count !== '' ? ` <span class="cnt">${count}</span>` : ''}</summary><div class="acc-body">${body}</div></details>`;
}

const LV = { ok: ['Unauffällig', 'ok'], border: ['Grenzwertig', 'mid'], high: ['Erhöht', 'over'] };

function renderChild(p) {
  const box = $('result');
  const a = assessChild({
    age: p.age, tcMg: p.tcMg, ldlMg: p.ldlMgdl, hdlMg: p.hdlMg,
    tgMg: p.tg != null ? p.tg * TG_MGDL_PER_MMOL : null,
    nonHdlMg: p.nonHdlMmol != null ? p.nonHdlMmol * CHOL_MGDL_PER_MMOL : null,
    apoBMg: p.apoB,
    lpaHigh: p.lpaNmol != null ? p.lpaNmol >= 105 : null,
    familyPremature: p.familyPremature, parentHighChol: p.parentHighChol,
    parentFhGenetic: p.parentFhGenetic, childFhGenetic: p.fh,
  });
  const mg = unitOf(raw('ldl') != null ? 'ldl' : 'tc') === 'mgdl';
  const cu = mg ? 'mg/dL' : 'mmol/L';
  const show = (x) => (x == null ? '–' : (mg ? n1(x, 0) : n1(x / CHOL_MGDL_PER_MMOL, 2)));
  const showTg = (x) => (x == null ? '–' : (unitOf('tg') === 'mgdl' ? n1(x, 0) : n1(x / TG_MGDL_PER_MMOL, 2)));
  const tgU = unitOf('tg') === 'mgdl' ? 'mg/dL' : 'mmol/L';
  const rowsHtml = a.rows.map((r) => {
    const isTg = r.key === 'tg'; const isApo = r.key === 'apoB';
    const f = isTg ? showTg : (isApo ? (x) => n1(x, 0) : show);
    const u = isTg ? tgU : (isApo ? 'mg/dL' : cu);
    const [lab, c] = LV[r.level];
    const ref = r.dir === 'down' ? `&gt; ${f(r.cut[0])}` : `&lt; ${f(r.cut[0])}`;
    return `<tr><th>${r.label}<small>${u}</small></th><td>${ref}</td><td class="${c}">${f(r.value)}</td><td class="${c}">${lab}</td></tr>`;
  }).join('');
  const [olab] = LV[a.overall];
  const fhCls = a.fh.status === 'clinical' || a.fh.status === 'definite' ? 'over' : '';
  const notes = [...a.notes];
  if (p.ldlSource && p.ldlSource !== 'gemessen') notes.push(`LDL-C geschätzt (${p.ldlSource}). Bei Kindern zählt der gemessene Wert.`);
  const items = (arr) => arr.map((t) => `<div class="item"><h3>${t.title}</h3><p>${t.text}</p></div>`).join('');
  box.innerHTML = `
    <section class="card hero">
      <div class="k">Kinder-Lipide · ${p.age} J.</div>
      <div class="lvl lvl-${a.overall === 'ok' ? 'niedrig' : a.overall === 'border' ? 'maessig' : 'hoch'}">${olab}</div>
      <ul class="why"><li>Für Kinder gibt es keinen SCORE2/PREVENT. Bewertet wird nach Referenzbereichen und FH-Kriterien.</li>
      <li>Keine Medikamentenvorschläge: Lipidsenker bei Kindern entscheidet nur die Fachärztin / der Facharzt.</li></ul>
    </section>
    <section class="card">
      <div class="k">Referenzbereiche (NHLBI 2011)</div>
      <table class="si"><thead><tr><th></th><th>Soll</th><th>Ist</th><th></th></tr></thead><tbody>${rowsHtml}</tbody></table>
      ${notes.length ? `<p class="muted">${notes.join(' ')}</p>` : ''}
    </section>
    <section class="card">
      <div class="k">Familiäre Hypercholesterinämie</div>
      <p class="${fhCls}">${a.fh.text}</p>
      <div class="k" style="margin-top:10px">Lp(a)</div>
      <p class="${a.lpa.status === 'high' ? 'over' : ''}">${a.lpa.text}</p>
    </section>
    ${acc('Fragen für den Kinderarzt', `<ul class="clean">${CHILD_QUESTIONS.map((q) => `<li>${q}</li>`).join('')}</ul>`, CHILD_QUESTIONS.length)}
    ${acc('Lebensstil', items(CHILD_LIFESTYLE), CHILD_LIFESTYLE.length)}
    ${acc('Quellen', `<ul class="clean sources">${CHILD_SOURCES.map((s) => `<li>${s}</li>`).join('')}</ul><p class="muted">Referenzwerte stammen aus US-Daten. Das Labor kann eigene Referenzbereiche angeben, die dann gelten. Stand: Dezember 2026.</p>`)}
  `;
  box.hidden = false;
  save();
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function compute() {
  const box = $('result');
  const p = collect();
  const missing = [];
  if (!p.age) missing.push(['age', 'Alter']);
  if (p.tc == null) missing.push(['tc', 'Gesamtcholesterin']);
  if (p.hdl == null) missing.push(['hdl', 'HDL']);
  if (missing.length) {
    for (const [id] of missing) { openFor(id); setHint(id, 'Pflichtfeld', 'warn'); }
    box.innerHTML = `<p class="err">Bitte ergänzen: ${missing.map((m) => m[1]).join(', ')}.</p>`;
    box.hidden = false;
    $(missing[0][0]).focus();
    return;
  }

  if (isChild(p.age)) { renderChild(p); return; }

  const hasSbp = p.sbp != null;

  let s2 = null;
  const s2ok = score2Applicable(p.age);
  if (s2ok.ok && hasSbp) {
    s2 = score2({
      region: p.region, age: p.age, sex: p.sex, smoker: p.smoker,
      sbp: p.sbp, diabetes: p.diabetes, tc: p.tc, hdl: p.hdl,
    });
  }

  let prev10 = null; let prev30 = null; let prevModel = null;
  const pok = preventApplicable(p.age);
  if (pok.ok && hasSbp && p.bmi && p.egfr) {
    const inp = {
      age: p.age, sex: p.sex, sbp: p.sbp, bp_tx: p.bp_tx,
      total_c: p.tc, hdl_c: p.hdl, chol_unit: 'mmol/L',
      statin: p.onStatin, dm: p.diabetesFlag, smoking: p.smoker,
      egfr: p.egfr, bmi: p.bmi, hba1c: p.hba1c, uacr: p.uacr,
    };
    prevModel = selectPreventModel(inp);
    prev10 = estimatePrevent(inp, '10yr');
    prev30 = estimatePrevent(inp, '30yr');
  }

  const esc = classifyEscRisk({
    ascvd: p.ascvd, egfr: p.egfr, fh: p.fh, diabetes: p.diabetesFlag,
    albuminuria: p.albuminuria, ldlMmol: p.ldlMmol, sbp: p.sbp,
    score2Percent: s2 ? s2.percent : null,
    score2Class: s2 ? s2.classification : null,
    age: p.age,
  });
  const targets = lipidTargetsEsc(esc.level);
  const enh = riskEnhancers(p);
  const meds = medicationPlan({ ...p, level: esc.level, ldlMmol: p.ldlMmol, tgMmol: p.tgMmol });
  const tips = lifestyleTips({ ...p, smoker: !!p.smoker, diabetes: p.diabetesFlag });

  // Stufe
  const provisional = !s2 && esc.level === 'niedrig';
  const reasons = esc.reasons.map(deReason);
  if (provisional) {
    reasons.push(hasSbp
      ? (s2ok.reason || 'Kein SCORE2 berechenbar.') + ' Stufe nur aus Klinik und Laborwerten.'
      : 'Ohne systolischen Blutdruck kein SCORE2 – Stufe nur aus Klinik und Laborwerten.');
  }
  const levelCard = `
    <section class="card hero">
      <div class="k">ESC-Risiko</div>
      <div class="lvl lvl-${esc.level}">${LEVEL_DE[esc.level]}${provisional ? '<small> vorläufig</small>' : ''}</div>
      ${reasons.length ? `<ul class="why">${reasons.map((r) => `<li>${r}</li>`).join('')}</ul>` : ''}
    </section>`;

  // Scores
  let scoreCard;
  if (!hasSbp) {
    scoreCard = `
      <section class="card">
        <div class="k">SCORE2 &amp; PREVENT</div>
        <p class="muted">Brauchen den systolischen Blutdruck.</p>
        <button type="button" class="link" data-goto="sbp">Blutdruck eintragen</button>
      </section>`;
  } else {
    const s2part = s2
      ? `<div class="num">${n1(s2.percent, 1)} %</div>
         <div class="muted">${s2.model}, 10 J. · ${S2_DE[s2.classification] || s2.classification}</div>
         ${p.diabetesFlag ? '<div class="muted warn-t">Bei Diabetes nicht validiert</div>' : ''}`
      : `<p class="muted">${s2ok.reason || 'Nicht berechenbar.'}</p>`;
    let prevPart;
    if (prev10) {
      const band = preventBand(prev10.ascvd);
      prevPart = `<div class="num">${pct(prev10.ascvd)}</div>
        <div class="muted">ASCVD 10 J. · ${band ? band.label : ''}</div>
        <details class="mini"><summary>mehr</summary>
          <ul class="clean">
            <li>Gesamt-CVD 10 J.: ${pct(prev10.total_cvd)}</li>
            <li>Herzinsuffizienz 10 J.: ${pct(prev10.heart_failure)}</li>
            <li>ASCVD 30 J.: ${pct(prev30.ascvd)}${p.age > 59 ? ' (ab 60 J. mit Vorsicht)' : ''}</li>
            <li>Gesamt-CVD 30 J.: ${pct(prev30.total_cvd)}</li>
            <li>Modell: ${prevModel}</li>
          </ul>
        </details>`;
    } else if (!pok.ok) {
      prevPart = `<p class="muted">${pok.reason}</p>`;
    } else {
      const need = [];
      if (!p.bmi) need.push('BMI oder Größe/Gewicht');
      if (!p.egfr) need.push('eGFR oder Kreatinin');
      prevPart = `<p class="muted">Braucht ${need.join(' und ')}.</p>`;
    }
    scoreCard = `
      <section class="card">
        <div class="duo">
          <div><div class="k">SCORE2</div>${s2part}</div>
          <div><div class="k">PREVENT</div>${prevPart}</div>
        </div>
      </section>`;
  }

  // Lipide Soll / Ist in der Einheit, die eingegeben wurde
  const mg = unitOf(raw('ldl') != null ? 'ldl' : 'tc') === 'mgdl';
  const cu = mg ? 'mg/dL' : 'mmol/L';
  const showC = (mmol) => (mmol == null ? '–' : (mg ? n1(mmol * CHOL_MGDL_PER_MMOL, 0) : n1(mmol, 2)));
  const apoGl = unitOf('apoB') === 'gl';
  const showApo = (mgdl) => (mgdl == null ? '–' : (apoGl ? n1(mgdl / 100, 2) : n1(mgdl, 0)));
  const cls = (ist, soll) => (ist == null || soll == null ? '' : (ist >= soll ? 'over' : 'ok'));
  const est = p.ldlSource && p.ldlSource !== 'gemessen';
  const rows = [
    `<tr><th>LDL-C${est ? '*' : ''}<small>${cu}</small></th>
      <td>&lt; ${mg ? targets.ldlMgdl : n1(targets.ldlMmol, 1)}</td>
      <td class="${cls(p.ldlMmol, targets.ldlMmol)}">${showC(p.ldlMmol)}</td></tr>`,
    `<tr><th>Non-HDL<small>${cu}</small></th>
      <td>&lt; ${mg ? targets.nonHdlMgdl : n1(targets.nonHdlMmol, 1)}</td>
      <td class="${cls(p.nonHdlMmol, targets.nonHdlMmol)}">${showC(p.nonHdlMmol)}</td></tr>`,
  ];
  if (targets.apoB || p.apoB != null) {
    rows.push(`<tr><th>ApoB<small>${apoGl ? 'g/L' : 'mg/dL'}</small></th>
      <td>${targets.apoB ? '&lt; ' + showApo(targets.apoB) : '–'}</td>
      <td class="${targets.apoB ? cls(p.apoB, targets.apoB) : ''}">${showApo(p.apoB)}</td></tr>`);
  }
  const notes = [];
  if (p.ldlMmol != null && p.ldlMmol >= targets.ldlMmol) {
    notes.push(`LDL muss um ${Math.ceil((1 - targets.ldlMmol / p.ldlMmol) * 100)} % sinken.`);
  }
  if (targets.pct) notes.push(`Zusätzlich ≥ ${targets.pct} % Senkung vom Ausgangswert.`);
  if (esc.level === 'sehr_hoch') notes.push('Zweites Ereignis binnen 2 Jahren: LDL < 1,0 mmol/L (40 mg/dL).');
  if (est) notes.push(`* geschätzt (${p.ldlSource})`);
  const lipidCard = `
    <section class="card">
      <div class="k">Lipidziel (ESC)</div>
      <table class="si">
        <thead><tr><th></th><th>Soll</th><th>Ist</th></tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
      ${notes.length ? `<p class="muted">${notes.join(' ')}</p>` : ''}
    </section>`;

  const enhHtml = enh.map((e) => `<div class="item"><h3>${e.title}</h3><p>${e.text}</p></div>`).join('');
  const tipsHtml = tips.map((t) => `<div class="item"><h3>${t.title}</h3><p>${t.text}</p></div>`).join('');
  const medsHtml = `<p class="muted">Leitlinien-übliche Dosen, keine Verordnung. Verträglichkeit, Wechselwirkungen, Leber-/CK-Werte und Kassenregeln klärt die Praxis.</p>`
    + meds.steps.map((s) => `<div class="item"><h3>${s.title}</h3><p>${s.text}${s.expected ? ' ' + s.expected : ''}</p>
      ${s.options ? `<ul class="clean">${s.options.map((o) => `<li><strong>${o.name}</strong> ${o.dose} – ${o.ldl}</li>`).join('')}</ul>` : ''}</div>`).join('');
  const srcHtml = `<ul class="clean sources">
      <li>SCORE2 working group. <em>Lancet</em> 2021;397:1998–2007. SCORE2-OP: <em>Eur Heart J</em> 2021;42:2439–2454. Deutschland = ESC Moderate-risk region.</li>
      <li>Mach F et al. ESC/EAS Dyslipidaemia 2019. <em>Eur Heart J</em> 2020;41:111–188 (Ziele, Fig. 3 Intensitäten, Tab. 8 Lebensstil).</li>
      <li>2025 Focused Update ESC/EAS Dyslipidaemia. <em>Eur Heart J</em> 2025;46:4359 (Bempedoinsäure, Lp(a), hs-CRP, Supplemente Klasse III).</li>
      <li>Visseren FLJ et al. ESC CVD Prevention 2021 (Risikostufen, SCORE2-Schwellen nach Alter).</li>
      <li>Khan SS et al. AHA PREVENT. <em>Circulation</em> 2024;149:430–449. Koeffizienten: CRAN preventr v0.11.0 / Table S12.</li>
      <li>Adams SP et al. Cochrane 2015, Atorvastatin-Dosen (LDL −37,1 % bis −51,7 %).</li>
      <li>Sampson M et al. JAMA Cardiol 2020 (LDL-Schätzung). Inker LA et al. NEJM 2021 (CKD-EPI 2021).</li>
      <li>ACC/AHA Cholesterol 2018 (Statin-Intensität). 2026 Dyslipidemia-Guideline: PREVENT, Lp(a) ≥ 125 nmol/L, CAC-Schwellen laut verfügbaren Zusammenfassungen – Volltext nicht Satz für Satz eingelesen.</li>
      <li>Einheiten: Cholesterin 38,67 · TG 88,57 · Glukose 18,016 · Kreatinin 88,4 · HbA1c IFCC = (NGSP − 2,15) × 10,929 · Lp(a) 1 mg/dL ≈ 2,5 nmol/L (assayabhängig).</li>
    </ul>
    <p class="muted">Stand: Dezember 2026.</p>`;

  box.innerHTML = `
    ${levelCard}
    ${scoreCard}
    ${lipidCard}
    ${acc('Medikation – Vorschlag fürs Arztgespräch', medsHtml, meds.steps.length)}
    ${acc('Lebensstil', tipsHtml, tips.length)}
    ${enh.length ? acc('Risk-Enhancer', enhHtml, enh.length) : ''}
    ${acc('Quellen', srcHtml)}
  `;
  box.hidden = false;
  box.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.goto;
    openFor(id);
    $(id).scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => $(id).focus(), 300);
  }));
  save();
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- Speichern / Laden ---------- */

function save() {
  const data = { v: {}, b: {}, c: {}, u: { ...units }, sex: sexValue(), region: $('region').value, open: [] };
  for (const id of NUM_FIELDS) {
    const el = $(id);
    if (!el) continue;
    data.v[id] = el.value;
    if (el.dataset.base) data.b[id] = el.dataset.base;
  }
  for (const id of CHECKS) data.c[id] = !!$(id)?.checked;
  data.open = [...document.querySelectorAll('details.sec')].map((d) => d.open);
  localStorage.setItem(STORE, JSON.stringify(data));
}

function migrateLegacy() {
  const old = JSON.parse(localStorage.getItem(LEGACY) || 'null');
  if (!old) return null;
  const data = { v: {}, b: {}, c: {}, u: {}, sex: old.sex, region: old.region };
  for (const id of NUM_FIELDS) {
    if (id === 'lpa') continue;
    if (old[id] != null && old[id] !== '') data.v[id] = String(old[id]);
  }
  if (old.unitChol) for (const id of ['tc', 'hdl', 'ldl', 'tg']) data.u[id] = old.unitChol === 'mgdl' ? 'mgdl' : 'mmol';
  if (old.creaUnit) data.u.crea = old.creaUnit === 'mgdl' ? 'mgdl' : 'umol';
  if (old.lpaNmol) { data.v.lpa = String(old.lpaNmol); data.u.lpa = 'nmol'; } else if (old.lpaMgdl) { data.v.lpa = String(old.lpaMgdl); data.u.lpa = 'mgdl'; }
  for (const id of CHECKS) if (old[id] != null) data.c[id] = !!old[id];
  return data;
}

function load() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(STORE) || 'null') || migrateLegacy(); } catch { data = null; }
  if (data) {
    Object.assign(units, data.u || {});
    if (data.sex === 'female') $('sexF').checked = true;
    if (data.region) $('region').value = data.region;
    for (const id of NUM_FIELDS) {
      const el = $(id);
      if (!el || data.v?.[id] == null) continue;
      el.value = String(data.v[id]).replace('.', ',');
      if (data.b?.[id]) el.dataset.base = data.b[id]; else syncBase(id);
    }
    for (const id of CHECKS) if ($(id) && data.c?.[id] != null) $(id).checked = !!data.c[id];
    if (Array.isArray(data.open)) {
      document.querySelectorAll('details.sec').forEach((d, i) => { if (data.open[i] != null) d.open = !!data.open[i]; });
    }
  }
  for (const id of NUM_FIELDS) { setUnitLabel(id); refreshHint(id); }
  updateCounts();
}

function example() {
  document.querySelectorAll('#form input').forEach((i) => {
    if (i.type === 'checkbox') i.checked = false; else if (i.type !== 'radio') { i.value = ''; i.dataset.base = ''; }
  });
  $('sexM').checked = true;
  $('region').value = 'Moderate';
  $('smoker').checked = true;
  setVal('age', 50);
  setVal('sbp', 140);
  setVal('tc', 6.3, 'mmol');
  setVal('hdl', 1.4, 'mmol');
  setVal('tg', 1.7, 'mmol');
  setVal('height', 178, 'cm');
  setVal('weight', 88, 'kg');
  setVal('egfr', 92);
  refreshDerived();
  updateCounts();
  compute();
}

/* ---------- Start ---------- */

document.addEventListener('DOMContentLoaded', () => {
  load();

  document.querySelectorAll('button.u[data-for]').forEach((b) => {
    b.addEventListener('click', () => toggleUnit(b.dataset.for));
  });
  for (const id of NUM_FIELDS) {
    const el = $(id);
    if (!el) continue;
    el.addEventListener('input', () => { syncBase(id); refreshHint(id); refreshDerived(); updateCounts(); save(); });
    el.addEventListener('change', () => { autoDetect(id); refreshDerived(); save(); });
  }
  document.querySelectorAll('#form input[type="checkbox"], #form input[type="radio"], #region').forEach((el) => {
    el.addEventListener('change', () => { refreshDerived(); updateCounts(); save(); });
  });
  document.querySelectorAll('details.sec').forEach((d) => d.addEventListener('toggle', save));

  const go = $('go');
  go.addEventListener('click', compute);
  const pressOn = () => go.classList.add('is-pressed');
  const pressOff = () => go.classList.remove('is-pressed');
  go.addEventListener('pointerdown', pressOn);
  go.addEventListener('touchstart', pressOn, { passive: true });
  window.addEventListener('pointerup', pressOff);
  window.addEventListener('pointercancel', pressOff);
  window.addEventListener('touchend', pressOff);
  window.addEventListener('touchcancel', pressOff);

  const menu = document.querySelector('details.menu');
  const closeMenu = () => { menu.open = false; };
  document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) closeMenu(); });
  $('example').addEventListener('click', () => { closeMenu(); example(); });
  $('print').addEventListener('click', () => { closeMenu(); window.print(); });
  $('reset').addEventListener('click', () => {
    closeMenu();
    localStorage.removeItem(STORE);
    localStorage.removeItem(LEGACY);
    location.reload();
  });

  let reopened = [];
  window.addEventListener('beforeprint', () => {
    reopened = [...document.querySelectorAll('#result details:not([open])')];
    reopened.forEach((d) => { d.open = true; });
  });
  window.addEventListener('afterprint', () => { reopened.forEach((d) => { d.open = false; }); reopened = []; });
});
