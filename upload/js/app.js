import { score2, score2Applicable } from './score2.js';
import { estimatePrevent, selectPreventModel, preventApplicable } from './prevent.js';
import {
  mmolCholFromMgdl, mgdlCholFromMmol, mmolTgFromMgdl, mgdlTgFromMmol,
  friedewaldMgdl, sampsonMgdl, nonHdl, bmiFrom, lpaNmolFromMgdl, lpaMgdlFromNmol,
} from './lipids.js';
import { ckdEpi2021, scrMgdlFromUmol } from './ckd-epi.js';
import {
  classifyEscRisk, lipidTargetsEsc, riskEnhancers, medicationPlan, lifestyleTips, preventBand,
} from './recommend.js';

const $ = (id) => document.getElementById(id);
const val = (id) => {
  const el = $(id);
  if (!el) return null;
  if (el.type === 'checkbox') return el.checked;
  const v = el.value;
  if (v === '' || v == null) return null;
  if (el.type === 'number') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return v;
};

function unitChol() { return val('unitChol') || 'mmol'; }
function toMmolChol(x) {
  if (x == null) return null;
  return unitChol() === 'mmol' ? x : mmolCholFromMgdl(x);
}
function toMgdlChol(x) {
  if (x == null) return null;
  return unitChol() === 'mgdl' ? x : mgdlCholFromMmol(x);
}
function toMmolTg(x) {
  if (x == null) return null;
  return unitChol() === 'mmol' ? x : mmolTgFromMgdl(x);
}
function toMgdlTg(x) {
  if (x == null) return null;
  return unitChol() === 'mgdl' ? x : mgdlTgFromMmol(x);
}

function collect() {
  const sex = val('sex') === 'female' ? 'female' : 'male';
  const age = val('age');
  const height = val('height');
  const weight = val('weight');
  const bmiEntered = val('bmi');
  const bmi = bmiEntered || bmiFrom(height, weight);
  const smoker = val('smoker') ? 1 : 0;
  const sbp = val('sbp');
  const diabetes = val('diabetes');
  const tc = toMmolChol(val('tc'));
  const hdl = toMmolChol(val('hdl'));
  const ldlM = toMmolChol(val('ldl'));
  const tg = toMmolTg(val('tg'));
  const tcMg = toMgdlChol(val('tc'));
  const hdlMg = toMgdlChol(val('hdl'));
  const tgMg = toMgdlTg(val('tg'));
  let ldlMg = toMgdlChol(val('ldl'));
  let ldlSource = ldlM != null ? 'gemessen' : null;
  if (ldlMg == null && tcMg != null && hdlMg != null && tgMg != null) {
    const s = sampsonMgdl(tcMg, hdlMg, tgMg);
    const f = friedewaldMgdl(tcMg, hdlMg, tgMg);
    ldlMg = s != null ? s : f;
    ldlSource = s != null ? 'Sampson/NIH' : (f != null ? 'Friedewald' : null);
  }
  const ldlMmol = ldlMg != null ? mmolCholFromMgdl(ldlMg) : ldlM;
  let egfr = val('egfr');
  let scr = val('crea');
  const creaUnit = val('creaUnit') || 'umol';
  if (egfr == null && scr != null && age && sex) {
    const scrMg = creaUnit === 'mgdl' ? scr : scrMgdlFromUmol(scr);
    egfr = ckdEpi2021({ scrMgdl: scrMg, age, sex });
  }
  let lpaNmol = val('lpaNmol');
  let lpaMgdl = val('lpaMgdl');
  if (lpaNmol == null && lpaMgdl != null) lpaNmol = lpaNmolFromMgdl(lpaMgdl);
  if (lpaMgdl == null && lpaNmol != null) lpaMgdl = lpaMgdlFromNmol(lpaNmol);
  return {
    age, sex, smoker, sbp, diabetes: diabetes ? 1 : 0, diabetesFlag: !!diabetes,
    tc, hdl, tg, tgMmol: tg, ldlMmol, ldlMgdl: ldlMg, ldlSource,
    nonHdlMmol: tc != null && hdl != null ? tc - hdl : null,
    apoB: val('apoB'),
    lpaNmol, lpaMgdl,
    hsCrp: val('hscrp'),
    hba1c: val('hba1c'),
    glucose: val('glucose'),
    egfr,
    uacr: val('uacr'),
    alt: val('alt'),
    ck: val('ck'),
    cac: val('cac'),
    bmi,
    ascvd: val('ascvd'),
    fh: val('fh'),
    familyPremature: val('familyPremature'),
    albuminuria: val('albuminuria'),
    southAsian: val('southAsian'),
    bp_tx: val('bptx'),
    onStatin: val('onStatin'),
    onHighIntensity: val('onHigh'),
    onEzetimibe: val('onEzetimibe'),
    onBempedoic: val('onBempedoic'),
    onPcsk9: val('onPcsk9'),
    statinIntolerant: val('statinIntolerant'),
    region: val('region') || 'Moderate',
    tcMg, hdlMg,
  };
}

const LEVEL_DE = {
  niedrig: 'Niedrig',
  maessig: 'Mäßig',
  hoch: 'Hoch',
  sehr_hoch: 'Sehr hoch',
  unbekannt: 'Unbekannt',
};

function pct(x, d = 1) {
  if (x == null || Number.isNaN(x)) return '–';
  return (x * 100).toFixed(d).replace('.', ',') + ' %';
}
function n1(x, d = 2) {
  if (x == null || Number.isNaN(x)) return '–';
  return Number(x).toFixed(d).replace('.', ',');
}

function card(title, body, extra = '') {
  return `<article class="card"><h2>${title}</h2>${body}${extra}</article>`;
}

function compute() {
  const box = $('result');
  const p = collect();
  const errors = [];
  if (!p.age) errors.push('Alter fehlt.');
  if (p.tc == null || p.hdl == null) errors.push('Gesamtcholesterin und HDL werden für SCORE2/PREVENT gebraucht.');
  if (errors.length) {
    box.innerHTML = `<p class="err">${errors.join(' ')}</p>`;
    box.hidden = false;
    return;
  }

  const hasSbp = p.sbp != null;
  const hasLipids = p.tc != null && p.hdl != null;

  let s2 = null;
  const s2ok = score2Applicable(p.age);
  if (s2ok.ok && hasSbp && hasLipids) {
    s2 = score2({
      region: p.region, age: p.age, sex: p.sex, smoker: p.smoker,
      sbp: p.sbp, diabetes: p.diabetes, tc: p.tc, hdl: p.hdl,
    });
  }

  let prev10 = null, prev30 = null, prevModel = null;
  const pok = preventApplicable(p.age);
  if (pok.ok && hasSbp && hasLipids && p.bmi && p.egfr) {
    const inp = {
      age: p.age, sex: p.sex, sbp: p.sbp, bp_tx: p.bp_tx,
      total_c: p.tc, hdl_c: p.hdl, chol_unit: 'mmol/L',
      statin: p.onStatin, dm: p.diabetesFlag, smoking: p.smoker,
      egfr: p.egfr, bmi: p.bmi,
      hba1c: p.hba1c, uacr: p.uacr,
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
  const meds = medicationPlan({
    ...p, level: esc.level, ldlMmol: p.ldlMmol, tgMmol: p.tgMmol,
  });
  const tips = lifestyleTips({ ...p, smoker: !!p.smoker, diabetes: p.diabetesFlag });

  const badge = `<span class="badge b-${esc.level}">${LEVEL_DE[esc.level]}</span>`;
  const s2html = s2
    ? `<div class="big">${n1(s2.percent, 1)} %</div><div>${s2.model}, 10 Jahre, Region ${p.region}</div>
       <div class="badge b-${esc.level}">${s2.classification}</div>
       ${p.diabetesFlag ? '<p class="err">SCORE2 ist nicht für Diabetes validiert; die Hochstufung folgt der ESC-Klinik, nicht dem Score allein.</p>' : ''}`
    : `<p>${!hasSbp ? 'SCORE2/OP braucht den systolischen Blutdruck. Klinik und Lipidziele laufen trotzdem.' : (!hasLipids ? 'SCORE2/OP braucht Gesamtcholesterin und HDL.' : (s2ok.reason || 'SCORE2 nicht berechnet.'))}</p>`;

  let prevHtml = '<p>PREVENT braucht zusätzlich BMI und eGFR (oder Kreatinin).</p>';
  if (!hasSbp) prevHtml = '<p>PREVENT braucht den systolischen Blutdruck (plus BMI und eGFR).</p>';
  else if (!hasLipids) prevHtml = '<p>PREVENT braucht Gesamtcholesterin und HDL (plus BMI und eGFR).</p>';
  else if (!pok.ok) prevHtml = `<p>${pok.reason}</p>`;
  if (prev10) {
    const band = preventBand(prev10.ascvd);
    prevHtml = `<div class="big">${pct(prev10.ascvd)}</div>
      <div>ASCVD 10 Jahre (${prevModel})</div>
      <div>${band ? band.label : ''}</div>
      <ul class="clean">
        <li>Gesamt-CVD 10 J.: ${pct(prev10.total_cvd)}</li>
        <li>Herzinsuffizienz 10 J.: ${pct(prev10.heart_failure)}</li>
        <li>ASCVD 30 J.: ${pct(prev30.ascvd)} ${p.age > 59 ? '(ab 60 J. mit Vorsicht)' : ''}</li>
        <li>Gesamt-CVD 30 J.: ${pct(prev30.total_cvd)}</li>
      </ul>`;
  }

  const ldlOver = p.ldlMmol != null && p.ldlMmol >= targets.ldlMmol;
  const nonOver = p.nonHdlMmol != null && p.nonHdlMmol >= targets.nonHdlMmol;
  const apoOver = p.apoB != null && targets.apoB != null && p.apoB >= targets.apoB;
  const ldlIst = p.ldlMmol == null
    ? '–'
    : `${n1(p.ldlMmol)} mmol/L (${n1(p.ldlMgdl, 0)} mg/dL)`;
  const nonIst = p.nonHdlMmol == null ? '–' : `${n1(p.nonHdlMmol)} mmol/L`;
  const apoIst = p.apoB == null ? '–' : `${n1(p.apoB, 0)} mg/dL`;
  const ldlSrc = p.ldlSource && p.ldlSource !== 'gemessen' ? ` <span class="muted">(${p.ldlSource})</span>` : '';

  box.innerHTML = `
    <div class="cards">
      ${card('ESC-Risikostufe', `<div class="big">${LEVEL_DE[esc.level]}</div>${badge}`)}
      ${card('SCORE2 / SCORE2-OP', s2html)}
      ${card('PREVENT (AHA)', prevHtml)}
      ${card('Lipidziel (ESC)', `
        <table class="si">
          <thead><tr><th></th><th>Soll</th><th>Ist</th></tr></thead>
          <tbody>
            <tr>
              <th>LDL-C</th>
              <td>&lt; ${n1(targets.ldlMmol, 1)} mmol/L<br>${targets.ldlMgdl} mg/dL</td>
              <td class="${p.ldlMmol == null ? '' : (ldlOver ? 'ist-over' : 'ist-ok')}">${ldlIst}${ldlSrc}</td>
            </tr>
            <tr>
              <th>Non-HDL</th>
              <td>&lt; ${n1(targets.nonHdlMmol, 1)} mmol/L<br>${targets.nonHdlMgdl} mg/dL</td>
              <td class="${p.nonHdlMmol == null ? '' : (nonOver ? 'ist-over' : 'ist-ok')}">${nonIst}</td>
            </tr>
            ${targets.apoB || p.apoB != null ? `<tr>
              <th>ApoB</th>
              <td>${targets.apoB ? '&lt; ' + targets.apoB + ' mg/dL' : '–'}</td>
              <td class="${p.apoB == null || !targets.apoB ? '' : (apoOver ? 'ist-over' : 'ist-ok')}">${apoIst}</td>
            </tr>` : ''}
          </tbody>
        </table>
        <p class="muted">${targets.note}</p>`)}
    </div>
    <section class="card" style="margin-top:10px">
      <h2>Warum diese Stufe</h2>
      <ul class="clean">${esc.reasons.map((r) => `<li>${r}</li>`).join('') || '<li>Nur der Score, keine klinische Hochstufung.</li>'}</ul>
    </section>
    ${enh.length ? `<section class="card" style="margin-top:10px"><h2>Risk-Enhancer</h2>${enh.map((e) => `<div class="enh"><h3>${e.title}</h3><p>${e.text}</p></div>`).join('')}</section>` : ''}
    <section class="card" style="margin-top:10px">
      <h2>Lebensstil – was am meisten bringt</h2>
      ${tips.map((t) => `<div class="tip"><h3>${t.title}</h3><p>${t.text}</p></div>`).join('')}
    </section>
    <section class="card" style="margin-top:10px">
      <h2>Medikation – Vorschlag für das Arztgespräch</h2>
      <p>Dosen sind Leitlinien-übliche Spannweiten, keine individuelle Verordnung. Verträglichkeit, Wechselwirkungen, Leber-/CK-Werte und Krankenkassenregeln entscheidet die behandelnde Praxis.</p>
      ${meds.steps.map((s) => `<div class="med"><h3>${s.title}</h3><p>${s.text}${s.expected ? ' ' + s.expected : ''}</p>
        ${s.options ? `<ul class="clean">${s.options.map((o) => `<li><strong>${o.name}</strong> ${o.dose} – ${o.ldl}</li>`).join('')}</ul>` : ''}
      </div>`).join('')}
    </section>
    <section class="card sources" style="margin-top:10px">
      <h2>Quellen</h2>
      <ul class="clean">
        <li>SCORE2 working group. <em>Lancet</em> 2021;397:1998–2007. SCORE2-OP: <em>Eur Heart J</em> 2021;42:2439–2454. Deutschland = ESC Moderate-risk region.</li>
        <li>Mach F et al. ESC/EAS Dyslipidaemia 2019. <em>Eur Heart J</em> 2020;41:111–188 (Ziele, Fig. 3 Intensitäten, Tab. 8 Lebensstil).</li>
        <li>2025 Focused Update ESC/EAS Dyslipidaemia. <em>Eur Heart J</em> 2025;46:4359. (Bempedoinsäure, Lp(a), hs-CRP, Supplemente Klasse III).</li>
        <li>Visseren FLJ et al. ESC CVD Prevention 2021 (Risikostufen, SCORE2-Schwellen nach Alter).</li>
        <li>Khan SS et al. AHA PREVENT. <em>Circulation</em> 2024;149:430–449. Koeffizienten: CRAN preventr v0.11.0 / Table S12.</li>
        <li>Adams SP et al. Cochrane 2015, Atorvastatin-Dosen (LDL −37,1 % bis −51,7 %).</li>
        <li>Sampson M et al. JAMA Cardiol 2020 (LDL-Schätzung). Inker LA et al. NEJM 2021 (CKD-EPI 2021).</li>
        <li>ACC/AHA Cholesterol 2018 (Statin-Intensität). 2026 Dyslipidemia-Guideline: PREVENT, Lp(a) ≥ 125 nmol/L, CAC-Schwellen laut verfügbaren Zusammenfassungen – Volltext nicht Satz für Satz eingelesen.</li>
      </ul>
    </section>
    <p class="sources">Stand der Auswertung: Dezember 2026. Werte bleiben im Browser (localStorage), nichts wird auf einen Server geschickt.</p>
  `;
  box.hidden = false;
  save();
}

const FIELDS = [
  'age','sex','region','height','weight','bmi','smoker','sbp','bptx','diabetes','ascvd','fh',
  'familyPremature','albuminuria','southAsian','tc','hdl','ldl','tg','apoB','lpaNmol','lpaMgdl',
  'hscrp','hba1c','glucose','egfr','crea','creaUnit','uacr','alt','ck','cac','onStatin','onHigh',
  'onEzetimibe','onBempedoic','onPcsk9','statinIntolerant','unitChol',
];

function save() {
  const data = {};
  for (const id of FIELDS) {
    const el = $(id);
    if (!el) continue;
    data[id] = el.type === 'checkbox' ? el.checked : el.value;
  }
  localStorage.setItem('cv-risiko-v1', JSON.stringify(data));
}
function load() {
  try {
    const data = JSON.parse(localStorage.getItem('cv-risiko-v1') || 'null');
    if (!data) return;
    for (const id of FIELDS) {
      const el = $(id);
      if (!el || data[id] == null) continue;
      if (el.type === 'checkbox') el.checked = !!data[id];
      else el.value = data[id];
    }
  } catch { /* ignore */ }
}

function example() {
  $('age').value = 50;
  $('sex').value = 'male';
  $('region').value = 'Moderate';
  $('smoker').checked = true;
  $('sbp').value = 140;
  $('diabetes').checked = false;
  $('unitChol').value = 'mmol';
  $('tc').value = 6.3;
  $('hdl').value = 1.4;
  $('ldl').value = '';
  $('tg').value = 1.7;
  $('height').value = 178;
  $('weight').value = 88;
  $('egfr').value = 92;
  $('bptx').checked = false;
  compute();
}

document.addEventListener('DOMContentLoaded', () => {
  load();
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
  $('example').addEventListener('click', example);
  $('print').addEventListener('click', () => window.print());
  $('reset').addEventListener('click', () => {
    localStorage.removeItem('cv-risiko-v1');
    location.reload();
  });
});
