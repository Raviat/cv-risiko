# CV-Risiko

Statischer Browser-Rechner (kein Server, keine Konten) für:

- **SCORE2** und **SCORE2-OP** (ESC, Deutschland = Moderate-risk region)
- **PREVENT** 10- und 30-Jahres-Risiko (AHA 2024, inkl. HbA1c/UACR wenn angegeben)
- ESC-Risikostufe und **LDL-/Non-HDL-/ApoB-Ziele**
- Risk-Enhancer (Lp(a), hs-CRP, CAC, Familie)
- Lebensstil und **Medikationsvorschlag mit Dosis** als Gesprächsgrundlage für den Arztbesuch

**Kein Medizinprodukt, keine Therapie.** Alles bleibt lokal im Browser (`localStorage`).

## Öffnen

https://raviat.github.io/cv-risiko/

## Nutzen

```bash
npm test          # SCORE2/PREVENT-Referenzbeispiele + Syntax
npm run dev       # http://localhost:5174  (upload/)
```

Oder `upload/index.html` über einen lokalen HTTP-Server öffnen (Module brauchen `http://`, nicht `file://`).

## Was der Rechner nicht ist

- Kein Ersatz für HeartScore, den AHA PREVENT-Rechner oder eine lipidologische Sprechstunde
- SCORE2 ist **nicht** für Diabetes validiert; Diabetes stuft ESC klinisch hoch
- Die ACC/AHA-Dyslipidemia-Guideline 2026 ist über Zusammenfassungen (PREVENT, Lp(a) ≥ 125 nmol/L, CAC) einbezogen, nicht Satz für Satz aus dem Volltext
- Inclisiran: LDL-Senkung ja, ESC 2025 ohne abgeschlossene Outcome-Daten für reine CV-Risikoreduktion

## Quellen (Auswahl)

- SCORE2 working group. *Lancet* 2021;397:1998–2007
- SCORE2-OP working group. *Eur Heart J* 2021;42:2439–2454
- Mach F et al. ESC/EAS Dyslipidaemia 2019. *Eur Heart J* 2020;41:111–188
- 2025 Focused Update ESC/EAS Dyslipidaemia. *Eur Heart J* 2025;46:4359
- Khan SS et al. PREVENT. *Circulation* 2024;149:430–449 (Koeffizienten: preventr v0.11.0 / Table S12)
- Adams SP et al. Cochrane atorvastatin 2015
- Sampson M et al. *JAMA Cardiol* 2020; Inker LA et al. CKD-EPI 2021. *NEJM* 2021

## Änderungsprotokoll

- Kindermodus (Alter 1–17): Referenzbereiche NHLBI 2011, FH-Kriterien EAS 2026, Lp(a)-Hinweis, Fragen fürs Arztgespräch. Kein SCORE2/PREVENT, keine Medikation. Branch `chris/kindermodus`.
- Formular minimalistisch: Abschnitte zum Einklappen, Menü ⋯, Ergebnis kompakt mit Einklapp-Blöcken.
- Einheit pro Feld: antippen = umrechnen, falsche Einheit wird erkannt, Gegenwert unter dem Feld.
- Ergebnis-Disclaimer entfernt; Rechen-Button färbt sich beim Drücken.
- Lipidkarte als Soll/Ist (LDL, Non-HDL, ApoB).
- Blutdruck optional: ohne SBP keine SCORE2/PREVENT, Klinik und Lipidziele bleiben.
- GitHub Pages für `upload/` (öffentlicher Aufruf-Link).
- `initial` – Erste Version: SCORE2/OP, PREVENT, ESC-Ziele, Arztgespräch-Vorschlag, Referenztests.
