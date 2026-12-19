# MANUAL – CV-Risiko

Zuletzt aktualisiert: 2026-12-19

## Dateien

| Pfad | Rolle |
| --- | --- |
| `upload/index.html` | Oberfläche |
| `upload/css/app.css` | Layout, Print |
| `upload/js/score2.js` | SCORE2 / SCORE2-OP |
| `upload/js/prevent.js` + `prevent-coeffs.js` | AHA PREVENT |
| `upload/js/lipids.js` | Einheiten, Friedewald, Sampson |
| `upload/js/ckd-epi.js` | CKD-EPI creatinine 2021 |
| `upload/js/recommend.js` | ESC-Stufe, Ziele, Tipps, Medikation |
| `upload/js/app.js` | Formular → Rechnung → HTML |
| `tests/test-engines.mjs` | Lancet/Circulation-Referenzbeispiele |
| `scripts/check.mjs` | HTML/JS-Syntax |
| `scripts/dev.mjs` | statischer Server, Port 5174 |

## Abläufe

1. Werte eintragen (mmol/L Standard). Systolischer Blutdruck ist optional: ohne ihn entfallen SCORE2 und PREVENT, Klinik und Lipidziele bleiben. LDL darf leer bleiben, dann Sampson (sonst Friedewald).
2. eGFR direkt oder aus Kreatinin (CKD-EPI 2021, ohne Race).
3. „Einschätzung berechnen“. Speichert nach `localStorage` Key `cv-risiko-v1`. Lipidkarte zeigt Soll/Ist (LDL, Non-HDL, ApoB). Der gelbe Hinweis steht nur oben im Formular.
4. „Beispiel“ lädt den SCORE2-Fall: 50 J., Mann, Raucher, 140 mmHg, TC 6.3, HDL 1.4, Region Moderate → 8,1 %.

## Konfiguration

Keine. Keine Env-Variablen, keine Backend-API.

## Tests

```bash
npm test
```

Erwartet Exit 0. SCORE2 Table 4 und SCORE2-OP Table 3 exakt auf 1 Dezimale; PREVENT Table S25 auf 3 Dezimale (Wahrscheinlichkeit).

## Veröffentlichen

Repo öffentlich. GitHub Pages liefert `upload/` unter https://raviat.github.io/cv-risiko/ (Workflow `.github/workflows/pages.yml`, Quelle `main`). Disclaimer in `index.html` bleibt sichtbar.

## Typische Fehler

- `file://` lädt ES-Module nicht → `npm run dev`
- Ohne systolischen Blutdruck: keine SCORE2/PREVENT-Zahl, Rest der Einschätzung läuft
- PREVENT ohne BMI und eGFR/Kreatinin wird übersprungen
- SCORE2 unter 40 oder über 89: Hinweis statt Zahl
- Diabetes: SCORE2-Zahl kann angezeigt werden, Stufe kommt aus ESC-Klinik

## Offene Punkte

- SCORE2-Diabetes-Koeffizienten fehlen (nur Warnung)
- ACC/AHA-2026-Volltext nicht Satz für Satz eingelesen
- Kein PWA-Install, kein Service Worker
