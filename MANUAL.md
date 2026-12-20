# MANUAL – CV-Risiko

Zuletzt aktualisiert: 2026-12-20

## Dateien

| Pfad | Rolle |
| --- | --- |
| `upload/index.html` | Oberfläche |
| `upload/css/app.css` | Layout, Print |
| `upload/js/score2.js` | SCORE2 / SCORE2-OP |
| `upload/js/prevent.js` + `prevent-coeffs.js` | AHA PREVENT |
| `upload/js/lipids.js` | Lipid-Faktoren, Friedewald, Sampson |
| `upload/js/units.js` | Einheit pro Feld: Umrechnung, Plausibilitätsbereiche, Erkennung |
| `upload/js/ckd-epi.js` | CKD-EPI creatinine 2021 |
| `upload/js/recommend.js` | ESC-Stufe, Ziele, Tipps, Medikation |
| `upload/js/pediatric.js` | Kindermodus: NHLBI-Referenzbereiche, EAS-FH-Kriterien, Lp(a) |
| `upload/js/app.js` | Formular → Rechnung → HTML |
| `tests/test-engines.mjs` | Lancet/Circulation-Referenzbeispiele |
| `tests/test-units.mjs` | Umrechnungen und Einheiten-Erkennung |
| `tests/test-pediatric.mjs` | Kinder-Schwellen und FH-Kriterien an den Grenzen |
| `scripts/check.mjs` | HTML/JS-Syntax, DOM-IDs aus app.js existieren |
| `scripts/dev.mjs` | statischer Server, Port 5174 |

## Abläufe

1. Formular in Abschnitten zum Einklappen; offen sind nur Person und Lipide. Pflicht: Alter, Gesamtcholesterin, HDL. Systolischer Blutdruck optional: ohne ihn entfallen SCORE2 und PREVENT, Klinik und Lipidziele bleiben. LDL darf leer bleiben, dann Sampson (sonst Friedewald).
2. Jedes Laborfeld hat eine eigene Einheit. Antippen der Einheit rechnet den Wert um (Basiswert bleibt exakt, keine Rundungsdrift). Passt eine Zahl nur zur anderen Einheit (z. B. Cholesterin 210 in mmol/L), stellt das Feld beim Verlassen selbst um. Unter dem Feld steht der Wert in der anderen Einheit. Komma und Punkt gehen beide.
3. eGFR direkt oder aus Kreatinin (CKD-EPI 2021, ohne Race).
4. „Einschätzung berechnen“. Speichert nach `localStorage` Key `cv-risiko-v2` (Werte, Einheiten, offene Abschnitte; v1 wird beim ersten Laden übernommen). Lipidkarte zeigt Soll/Ist in der eingegebenen Einheit. Medikation, Lebensstil, Risk-Enhancer und Quellen sind eingeklappt.
5. Menü ⋯ oben rechts: Beispiel, Drucken (klappt alles auf), Formular leeren. „Beispiel“ lädt den SCORE2-Fall: 50 J., Mann, Raucher, 140 mmHg, TC 6.3, HDL 1.4, Region Moderate → 8,1 %.

6. Kindermodus: Alter 1–17 schaltet die Auswertung um (`isChild`). Es gibt keine Scores und keine Medikation. Ausgabe: Ampel je Wert (NHLBI 2011 Tab. 9-1, mg/dL; TG getrennt für < 10 und ≥ 10 J.), FH-Einordnung nach EAS 2026 (LDL > 4,5 mmol/L; > 3,5 bei früher Familien-KHK oder hohem Cholesterin bei einem Elternteil; > 3,0 bei Elternteil mit genetischer FH; Kind genetisch positiv = definitiv), Lp(a) ≥ 105 nmol/L erhöht. Zusatzfelder in „Vorerkrankungen & Familie“: Elternteil mit hohem Cholesterin, Elternteil mit genetischer FH; Haken „Familiäre Hypercholesterinämie“ = beim Kind genetisch gesichert. Referenzwerte sind US-Daten, Laborbereiche gehen vor.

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
