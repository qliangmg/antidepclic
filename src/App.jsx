import { useState } from "react";
import {
  symptoms, contraindications, ciColors, medications, medLabel,
  molecules, intensityLabels, intensityColors, intensityBg, sourcesData
} from "./data";

const TEAL = "#1D9E75";

// Icônes d'organes (healthicons, non incluses dans Tabler) — foie et reins
const ORGAN_SVG = {
  "hc-liver": `<path fill="currentColor" d="M154.13 98.45c-74.523-.454-118.57 44.693-124.821 87.952c-13.777 104.53-24.78 197.596 42.572 226.59c21.234 9.14 139.689-96.135 223.23-119.239c10.255-63.758 9.712-95.298 3.509-157.142c0 0-3.245-18.8-17.582-21.94c-29.596-6.482-80.816-16.355-126.909-16.22zm267.935 10.313c-30.34-.091-65.864 3.56-95.367 9.5c-6.687 1.347-10.656 15.303-9.916 19.024c5.8 59.214 6.503 87.53-2.395 149.486c165.98-69.253 180.409-116.413 178.531-136.756c-2.967-32.153-33.145-41.14-70.853-41.254M284.659 314.628c-39.357 14.62-79.953 40.882-113.676 64.54c20.086 5.945 56.674 6.638 74.525-3.397c18.28-15.838 34.462-37.393 39.15-61.143z"/>`,
  "hc-kidneys": `<path fill="currentColor" d="M344.1 40.2c-10 4.77-17.3 11.14-20.6 18.48s-3.5 16.4 3.3 29.82c4.8 9.28 14.3 20.4 23.7 32.7c9.4 12.2 18.8 25.9 22.4 42.2c4.7 21.5-2.9 44-8.9 63.8c-3.1 10-5.8 19.3-7 26.9s-.6 13.2 1.1 16.5c6.1 11.4 14.3 16.3 25 17.9s24.1-1 37.5-7.1c26.9-12 53.3-37.9 61.4-61.3c6.4-18.3 4.5-63-8.3-103.2c-12.7-40.18-35.8-75.54-65.2-83.88c-19.7-4.57-47.3-.68-64.4 7.18m-240.6-7.16C74.09 41.39 51.04 76.75 38.25 117C25.46 157.1 23.63 201.8 30 220.1c8.14 23.4 34.53 49.3 61.39 61.3c13.41 6.1 26.81 8.7 37.51 7.1s18.9-6.5 25-17.9c1.7-3.3 2.3-8.9 1.1-16.5s-3.9-16.9-7-26.9c-6-19.8-13.6-42.3-8.9-63.8c3.6-16.3 13-30 22.4-42.2c9.4-12.3 18.9-23.42 23.7-32.7c6.8-13.42 6.6-22.48 3.3-29.82s-10.6-13.7-20.6-18.47c-21-7-42.9-13.15-64.4-7.17m59.1 118.86c-3 5.9-5 11.6-6.3 17.2c12.6 6.3 23.8 13.8 28.3 20.4c25 36.3 33.8 107.5 35 168.9c1.1 61.4-4.5 121-4.5 121l17.8 2s5.8-60.6 4.6-123.4c-1.1-62.7-8.3-135.4-38.1-178.7c-8.3-12-22.3-20.7-36.8-27.4m186.8 0c-14.5 6.7-28.5 15.4-36.8 27.4c-29.8 43.3-37 116-38.1 178.7c-1.2 62.8 4.6 123.4 4.6 123.4l17.8-2s-5.6-59.6-4.5-121c1.2-61.4 10-132.6 35-168.9c4.5-6.6 15.7-14.1 28.3-20.4c-1.3-6.1-3.8-12.4-6.3-17.2"/>`,
};

// Composant Icône : rend un SVG d'organe (hc-*) ou une icône Tabler (ti-*)
function Icon({ name, size, color, className, style }) {
  if (ORGAN_SVG[name]) {
    return (
      <svg viewBox="0 0 512 512" width={size} height={size} fill={color || "currentColor"} style={{ flexShrink: 0, ...style }} aria-hidden dangerouslySetInnerHTML={{ __html: ORGAN_SVG[name] }} />
    );
  }
  return <i className={`ti ${name}`} style={{ fontSize: size, color, ...style }} aria-hidden></i>;
}


function computeResults(symptomScores, selectedCI, selectedMeds) {
  const activeSymptoms = Object.entries(symptomScores).filter(([, v]) => v > 0);
  if (activeSymptoms.length === 0) return [];

  const results = [];
  for (const mol of molecules) {
    // Exclusions — CI terrain absolues
    if (mol.ci_absolues.some(ci => selectedCI.includes(ci))) continue;
    if (selectedCI.includes("grossesse") && mol.grossesse === "contraindicated") continue;
    if (selectedCI.includes("ih") && mol.ih === "contraindicated") continue;
    if (selectedCI.includes("ir_severe") && mol.ir === "contraindicated") continue;
    // Exclusion — patient mineur : ne garder que les molécules ayant une AMM pédiatrique,
    // dans le cadre de leur indication validée chez l'enfant (prescription en médecine générale).
    if (selectedCI.includes("mineur")) {
      if (mol.mineur === "hors_amm" || mol.mineur === "non") continue;
      // Sertraline : AMM pédiatrique limitée au TOC → exclue si le patient n'a pas de TOC
      if (mol.mineur === "amm_toc" && !(symptomScores["toc"] > 0)) continue;
    }
    // Exclusions — interactions médicamenteuses contre-indiquées
    if (mol.interactions_ci.some(m => selectedMeds.includes(m))) continue;

    const matchedSymptoms = activeSymptoms
      .filter(([id]) => mol.indications.includes(id))
      .map(([id, v]) => ({ id, intensity: v }));
    if (matchedSymptoms.length === 0) continue;

    // Sévérité totale des symptômes actifs (pondération de l'intensité)
    const totalSeverity = activeSymptoms.reduce((acc, [, v]) => acc + v, 0);
    const coveredSeverity = matchedSymptoms.reduce((acc, { intensity }) => acc + intensity, 0);
    const weightedScore = coveredSeverity;
    // MATCH = part de la sévérité totale couverte (hypothèse d'efficacité 100 %)
    const coverage = coveredSeverity / totalSeverity;
    const dynamicCoverage = Math.max(1, Math.round(coverage * 3));
    const score = weightedScore * 3 + (coverage === 1 ? 8 : 0) - (mol.line - 1) * 2;

    const warnings = [];
    if (selectedCI.includes("grossesse") && mol.grossesse === "avoid") warnings.push("Éviter si possible en grossesse");
    if (selectedCI.includes("grossesse") && mol.grossesse === "caution") warnings.push("Prudence en grossesse");
    if (selectedCI.includes("mineur") && mol.mineur === "non") warnings.push("Pas d'usage pédiatrique");
    if (selectedCI.includes("mineur") && mol.mineur === "amm_toc") warnings.push("AMM pédiatrique limitée au TOC");
    if (selectedCI.includes("mineur") && mol.mineur === "amm_depression") warnings.push("AMM pédiatrique (dépression, > 8 ans)");
    if (selectedCI.includes("mineur") && mol.mineur === "hors_amm") warnings.push("Hors AMM chez l'enfant");
    if (selectedCI.includes("sujet_age") && mol.ci_relatives.includes("sujet_age")) warnings.push("Prudence chez le sujet âgé");
    if (selectedCI.includes("ih") && mol.ih === "reduce") warnings.push("Réduire la dose de 50 % en IH");
    if (selectedCI.includes("ih") && mol.ih === "caution") warnings.push("Prudence en IH — surveiller les enzymes hépatiques");
    if (selectedCI.includes("ir_severe") && mol.ir === "reduce") warnings.push("Adapter la posologie en IR");
    if (selectedCI.includes("ir_severe") && mol.ir === "caution") warnings.push("Prudence en IR — surveiller la tolérance");
    if (selectedCI.includes("cardiopathie") && mol.ci_relatives.includes("cardiopathie")) warnings.push("Prudence en cas de cardiopathie");
    if (selectedCI.includes("epilepsie") && mol.ci_relatives.includes("epilepsie")) warnings.push("Abaisse le seuil épileptogène — surveillance rapprochée");

    // Warnings interactions médicamenteuses déconseillées
    const medWarnings = mol.interactions_warn.filter(m => selectedMeds.includes(m));

    results.push({ ...mol, matchedSymptoms, score, warnings, medWarnings, coverage, dynamicCoverage });
  }
  return results.sort((a, b) => b.score - a.score);
}

const classStyle = {
  "ISRS":             { bg: "#E1F5EE", color: "#0F6E56", border: "#5DCAA5", accent: "#1D9E75" },
  "IRSN":             { bg: "#EEEDFE", color: "#3C3489", border: "#AFA9EC", accent: "#534AB7" },
  "NaSSA":            { bg: "#FAECE7", color: "#993C1D", border: "#F0997B", accent: "#D85A30" },
  "Mélatoninergique": { bg: "#EAF3DE", color: "#3B6D11", border: "#97C459", accent: "#639922" },
  "Multimodal":       { bg: "#E8F0FB", color: "#1F4E8C", border: "#8FB8E8", accent: "#3B72C4" },
};

const statMeta = [
  { key: "couverture", label: "MATCH",  icon: "ti-target",  tip: "Adéquation avec les symptômes du patient" },
  { key: "anxiolyse",  label: "ANXIO.", icon: "ti-shield",  tip: "Effet anxiolytique" },
  { key: "sedation",   label: "SÉDAT.", icon: "ti-moon",    tip: "Effet sédatif" },
  { key: "demivie",    label: "T½",     icon: "ti-hourglass", tip: "Demi-vie d'élimination (barre pleine = demi-vie longue)" },
  { key: "tolerance",  label: "TOLER.", icon: "ti-heart",   tip: "Tolérance / profil de sécurité" },
];

const freqMeta = {
  frequent: { label: "Fréquent",  bg: "#FCEBEB", color: "#791F1F", border: "#F09595" },
  moderee:  { label: "Modéré",    bg: "#FAEEDA", color: "#633806", border: "#FAC775" },
  rare:     { label: "Rare",      bg: "#F1EFE8", color: "#5F5E5A", border: "#B4B2A9" },
};

function StatBar({ stat, value, accent, dynamic, max = 3 }) {
  const filled = Math.max(0, Math.min(max, value));
  const segs = Array.from({ length: max }, (_, i) => i + 1);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <i className={`ti ${stat.icon}`} style={{ fontSize: 13, color: "var(--color-text-secondary)", width: 14, flexShrink: 0 }} aria-hidden></i>
      <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--color-text-secondary)", width: 40, flexShrink: 0, letterSpacing: "0.02em" }}>{stat.label}</span>
      <div style={{ display: "flex", gap: 2, flex: 1 }}>
        {segs.map(n => (
          <div key={n} style={{ flex: 1, height: 8, borderRadius: 2, background: n <= filled ? accent : "var(--color-background-tertiary)", border: `0.5px solid ${n <= filled ? accent : "var(--color-border-tertiary)"}` }} />
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 3, minWidth: 30 }}>
        <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: filled > 0 ? accent : "var(--color-text-secondary)", fontWeight: filled > 0 ? 500 : 400 }}>{filled}/{max}</span>
        {dynamic && <span title="Calculé selon le profil du patient" style={{ fontSize: 9, color: accent, opacity: 0.7 }}>↻</span>}
      </div>
    </div>
  );
}

// Bloc coloré réutilisable pour les sous-sections du mini-RCP.
// palette = { bg, border, title } ; children = contenu déjà rendu.
function RcpBlock({ icon, title, palette, children }) {
  return (
    <div style={{ background: palette.bg, borderRadius: "var(--border-radius-md)", padding: "12px 14px", border: `0.5px solid ${palette.border}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <i className={`ti ${icon}`} style={{ fontSize: 14, color: palette.title }} aria-hidden></i>
        <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: palette.title, letterSpacing: "0.05em" }}>{title}</span>
      </div>
      {children}
    </div>
  );
}

// Liste "mot-clé · détail" en grille (points de vigilance) ou puces (CI).
function KeywordList({ items, mode, bullet, textColor }) {
  if (mode === "grid") {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "4px 14px" }}>
        {items.map((x, i) => (
          <div key={i} style={{ fontSize: 12, color: textColor, lineHeight: 1.5, display: "flex", gap: 5 }}>
            <span style={{ color: bullet, flexShrink: 0 }}>•</span>
            <span><strong>{x[0]}</strong> · {x[1]}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: textColor, lineHeight: 1.7 }}>
      {items.map((x, i) => <li key={i}><strong>{x[0]}</strong> — {x[1]}</li>)}
    </ul>
  );
}

// Palettes des sous-sections du mini-RCP
const rcpPalettes = {
  ci:        { bg: "#FCEBEB", border: "#F09595", title: "#A32D2D", bullet: "#A32D2D", text: "#791F1F" },
  vigilance: { bg: "#FAEEDA", border: "#FAC775", title: "#854F0B", bullet: "#BA7517", text: "#633806" },
  grossesse: { bg: "#FBEAF0", border: "#ED93B1", title: "#993556", text: "#72243E" },
};


export default function App() {
  const initScores = () => Object.fromEntries(symptoms.map(s => [s.id, 0]));
  const [accepted, setAccepted] = useState(false);
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState(1);
  const [symptomScores, setSymptomScores] = useState(initScores);
  const [selectedCI, setSelectedCI] = useState([]);
  const [selectedMeds, setSelectedMeds] = useState([]);
  const [results, setResults] = useState([]);
  const [expandedMol, setExpandedMol] = useState(null);
  const [openEffect, setOpenEffect] = useState({});
  const [showSources, setShowSources] = useState(false);

  const setScore = (id, val) => setSymptomScores(p => ({ ...p, [id]: p[id] === val ? 0 : val }));
  const toggleCI = id => setSelectedCI(p => p.includes(id) ? p.filter(c => c !== id) : [...p, id]);
  const toggleMed = id => setSelectedMeds(p => p.includes(id) ? p.filter(c => c !== id) : [...p, id]);
  const hasAnyScore = Object.values(symptomScores).some(v => v > 0);

  const handleSearch = () => {
    setResults(computeResults(symptomScores, selectedCI, selectedMeds));
    setExpandedMol(null);
    setStep(4);
  };
  const reset = () => {
    setStep(1); setSymptomScores(initScores()); setSelectedCI([]); setSelectedMeds([]);
    setResults([]); setExpandedMol(null); setChecked(false);
  };

  const nScores = Object.values(symptomScores).filter(v => v > 0).length;

  // ---- Disclaimer gate ----
  if (!accepted) return (
    <div style={{ maxWidth: 580, margin: "0 auto", padding: "2rem 1.25rem", fontFamily: "var(--font-sans)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: "1.75rem" }}>
        <div style={{ width: 38, height: 38, borderRadius: "var(--border-radius-md)", background: "#E1F5EE", border: "0.5px solid #5DCAA5", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <i className="ti ti-pill" style={{ fontSize: 20, color: TEAL }} aria-hidden></i>
        </div>
        <div>
          <span style={{ fontSize: 18, fontWeight: 500, color: "var(--color-text-primary)" }}>AntiDepClic</span>
          <p style={{ fontSize: 12, color: "var(--color-text-secondary)", margin: "2px 0 0" }}>Aide à la prescription — Dépression & troubles anxieux</p>
        </div>
      </div>
      <div style={{ background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-lg)", overflow: "hidden" }}>
        <div style={{ background: "#FAEEDA", borderBottom: "0.5px solid #FAC775", padding: "12px 18px", display: "flex", alignItems: "center", gap: 8 }}>
          <i className="ti ti-shield-check" style={{ fontSize: 16, color: "#854F0B", flexShrink: 0 }} aria-hidden></i>
          <span style={{ fontSize: 13, fontWeight: 500, color: "#633806" }}>Conditions d'utilisation — À lire avant d'accéder à l'outil</span>
        </div>
        <div style={{ padding: "18px" }}>
          {[
            { icon: "ti-user-check", title: "Public cible", text: <>Cet outil est exclusivement destiné aux <strong style={{ color: "var(--color-text-primary)" }}>professionnels de santé habilités à prescrire</strong> (médecins, internes en médecine). Il n'est pas destiné au grand public ni aux patients.</> },
            { icon: "ti-scale", title: "Aide à la décision — non substitutif", text: <>AntiDepClic est un <strong style={{ color: "var(--color-text-primary)" }}>outil d'aide à la décision thérapeutique</strong>, non un outil de diagnostic. Il ne remplace ni le jugement clinique, ni l'examen du patient, ni les sources de référence (RCP, Vidal, HAS/ANSM). <strong style={{ color: "var(--color-text-primary)" }}>Le prescripteur demeure seul responsable de ses décisions.</strong></> },
            { icon: "ti-alert-triangle", title: "Limites & mise à jour", text: <>Les recommandations sont basées sur les données disponibles au moment de la rédaction et peuvent ne pas refléter les évolutions récentes. En cas de doute, de forme sévère ou d'échec, une <strong style={{ color: "var(--color-text-primary)" }}>orientation vers la psychiatrie est recommandée.</strong></> },
            { icon: "ti-lock", title: "Données & confidentialité", text: <>Aucune donnée patient n'est collectée, transmise ou stockée. Les saisies restent locales à votre navigateur.</> },
          ].map((bloc, i, arr) => (
            <div key={i}>
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 6 }}>
                  <i className={`ti ${bloc.icon}`} style={{ fontSize: 14, color: TEAL }} aria-hidden></i>
                  <span style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-primary)" }}>{bloc.title}</span>
                </div>
                <p style={{ fontSize: 12, color: "var(--color-text-secondary)", margin: 0, lineHeight: 1.6 }}>{bloc.text}</p>
              </div>
              {i < arr.length - 1 && <div style={{ height: "0.5px", background: "var(--color-border-tertiary)", margin: "0 0 14px" }} />}
            </div>
          ))}
          <div style={{ marginTop: 18, background: "var(--color-background-secondary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-lg)", padding: "16px", display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ fontSize: 11, fontWeight: 500, color: "var(--color-text-secondary)", margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>Confirmation de lecture</p>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: checked ? TEAL : "#BA7517" }}>
              <i className={`ti ${checked ? "ti-circle-check" : "ti-hand-finger"}`} style={{ fontSize: 14 }} aria-hidden></i>
              <span style={{ fontWeight: 500 }}>{checked ? "Confirmation enregistrée" : "Cochez la case ci-dessous pour continuer"}</span>
            </div>
            <div onClick={() => setChecked(p => !p)} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "14px", background: checked ? "#E1F5EE" : "var(--color-background-primary)", border: `2px solid ${checked ? TEAL : "#BA7517"}`, borderRadius: "var(--border-radius-md)", cursor: "pointer", transition: "all 0.15s" }}>
              <div style={{ width: 22, height: 22, borderRadius: 5, flexShrink: 0, marginTop: 1, background: checked ? TEAL : "var(--color-background-primary)", border: `2px solid ${checked ? TEAL : "#BA7517"}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {checked ? <i className="ti ti-check" style={{ fontSize: 13, color: "white" }} aria-hidden></i> : <i className="ti ti-square" style={{ fontSize: 11, color: "#BA7517", opacity: 0.4 }} aria-hidden></i>}
              </div>
              <span style={{ fontSize: 12, color: checked ? "#085041" : "var(--color-text-primary)", lineHeight: 1.6 }}>
                Je suis un professionnel de santé habilité à prescrire. J'ai lu et j'accepte les conditions d'utilisation. Je reconnais que cet outil est une aide à la décision et que je reste seul responsable de mes prescriptions.
              </span>
            </div>
            <button onClick={() => { if (checked) setAccepted(true); }} disabled={!checked} style={{ width: "100%", padding: "11px", fontSize: 14, fontWeight: 500, background: checked ? TEAL : "var(--color-border-tertiary)", color: checked ? "white" : "var(--color-text-secondary)", border: "none", borderRadius: "var(--border-radius-md)", cursor: checked ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "all 0.2s" }}>
              <i className="ti ti-arrow-right" style={{ fontSize: 15 }} aria-hidden></i> Accéder à l'outil
            </button>
          </div>
        </div>
      </div>
      <p style={{ fontSize: 11, color: "var(--color-text-secondary)", textAlign: "center", marginTop: 14, lineHeight: 1.5 }}>AntiDepClic · Outil non certifié dispositif médical · Usage professionnel uniquement</p>
    </div>
  );

  const steps = [
    { n: 1, label: "Symptômes" },
    { n: 2, label: "Contre-indications" },
    { n: 3, label: "Médicaments" },
    { n: 4, label: "Résultats" },
  ];

  return (
    <div style={{ maxWidth: 680, margin: "0 auto", fontFamily: "var(--font-sans)" }}>
      {/* Header */}
      <div style={{ padding: "1.25rem 1.25rem 1rem", borderBottom: "0.5px solid var(--color-border-tertiary)", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: "var(--border-radius-md)", background: "#E1F5EE", border: "0.5px solid #5DCAA5", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <i className="ti ti-pill" style={{ fontSize: 20, color: TEAL }} aria-hidden></i>
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 18, fontWeight: 500, color: "var(--color-text-primary)" }}>AntiDepClic</span>
                <span style={{ fontSize: 10, padding: "2px 6px", background: "var(--color-background-secondary)", color: "var(--color-text-secondary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", fontFamily: "var(--font-mono)" }}>v2.0</span>
              </div>
              <p style={{ fontSize: 12, color: "var(--color-text-secondary)", margin: 0, marginTop: 1 }}>Aide à la prescription — Dépression & troubles anxieux</p>
            </div>
          </div>
          {step > 1 && (
            <button onClick={reset} style={{ fontSize: 11, padding: "6px 12px", display: "flex", alignItems: "center", gap: 6, background: "#FCEBEB", border: "0.5px solid #F09595", borderRadius: "var(--border-radius-md)", color: "#791F1F", cursor: "pointer", fontWeight: 500 }}>
              <i className="ti ti-refresh" style={{ fontSize: 12 }} aria-hidden></i> Réinitialiser
            </button>
          )}
        </div>
      </div>

      <div style={{ padding: "0 1.25rem 2rem" }}>
        {/* Step indicator */}
        <div style={{ marginBottom: "1.75rem" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {steps.map(({ n, label }, i, arr) => (
              <div key={n} style={{ display: "flex", alignItems: "center", flex: i < arr.length - 1 ? 1 : "none" }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
                  <div style={{ width: 30, height: 30, borderRadius: "50%", background: step > n ? TEAL : step === n ? "#E1F5EE" : "var(--color-background-secondary)", border: `${step >= n ? "1.5px" : "0.5px"} solid ${step >= n ? TEAL : "var(--color-border-tertiary)"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 500, color: step > n ? "white" : step === n ? "#085041" : "var(--color-text-secondary)", transition: "all 0.25s" }}>
                    {step > n ? <i className="ti ti-check" style={{ fontSize: 12 }}></i> : n}
                  </div>
                  <span style={{ fontSize: 10, color: step === n ? TEAL : "var(--color-text-secondary)", fontWeight: step === n ? 500 : 400, whiteSpace: "nowrap" }}>{label}</span>
                </div>
                {i < arr.length - 1 && <div style={{ flex: 1, height: "0.5px", background: step > n ? TEAL : "var(--color-border-tertiary)", margin: "0 8px", marginBottom: 16, transition: "background 0.25s" }} />}
              </div>
            ))}
          </div>
        </div>

        {/* STEP 1 — Symptômes */}
        {step === 1 && (
          <div>
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)", margin: "0 0 14px" }}>Évaluez l'intensité de chaque symptôme — recliquez pour effacer :</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {symptoms.map(s => {
                const val = symptomScores[s.id]; const active = val > 0;
                return (
                  <div key={s.id} style={{ background: active ? intensityBg[val] : "var(--color-background-primary)", border: `${active ? "1.5px" : "0.5px"} solid ${active ? intensityColors[val] : "var(--color-border-tertiary)"}`, borderRadius: "var(--border-radius-lg)", borderLeft: `4px solid ${active ? intensityColors[val] : "var(--color-border-tertiary)"}`, padding: "10px 14px", transition: "all 0.15s" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 140 }}>
                        <i className={`ti ${s.icon}`} style={{ fontSize: 18, color: active ? intensityColors[val] : "var(--color-text-secondary)", flexShrink: 0 }} aria-hidden></i>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 500, color: active ? intensityColors[val] : "var(--color-text-primary)", lineHeight: 1.2 }}>{s.label}</div>
                          <div style={{ fontSize: 11, color: "var(--color-text-secondary)", lineHeight: 1.3, marginTop: 1 }}>{s.desc}</div>
                        </div>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
                        <div style={{ display: "flex", gap: 5 }}>
                          {[1,2,3].map(n => (
                            <button key={n} onClick={() => setScore(s.id, n)} style={{ minWidth: 62, height: 32, padding: "0 10px", borderRadius: "var(--border-radius-md)", background: val === n ? intensityColors[n] : "var(--color-background-secondary)", border: `${val === n ? "1.5px" : "0.5px"} solid ${val === n ? intensityColors[n] : "var(--color-border-tertiary)"}`, color: val === n ? "white" : "var(--color-text-secondary)", fontSize: 12, fontWeight: 500, cursor: "pointer", transition: "all 0.1s" }}>{intensityLabels[n]}</button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop: "1.5rem", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{nScores} symptôme{nScores !== 1 ? "s" : ""} renseigné{nScores !== 1 ? "s" : ""}</span>
              <button onClick={() => setStep(2)} disabled={!hasAnyScore} style={{ opacity: hasAnyScore ? 1 : 0.4, display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", fontSize: 14, fontWeight: 500, background: TEAL, color: "white", border: "none", borderRadius: "var(--border-radius-md)", cursor: hasAnyScore ? "pointer" : "not-allowed" }}>
                Suivant <i className="ti ti-arrow-right" style={{ fontSize: 13 }} aria-hidden></i>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2 — Contre-indications */}
        {step === 2 && (
          <div>
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)", margin: "0 0 16px" }}>Contre-indications liées au <strong style={{ color: "var(--color-text-primary)" }}>terrain du patient</strong> — laisser vide si aucune :</p>
            {["Terrain", "Organe", "Cardiovasculaire", "Métabolique", "Neurologique"].map(cat => {
              const items = contraindications.filter(c => c.cat === cat);
              const catColor = ciColors[items[0].color];
              return (
                <div key={cat} style={{ marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: catColor.icon, flexShrink: 0 }} />
                    <span style={{ fontSize: 11, fontWeight: 500, color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{cat}</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
                    {items.map(c => {
                      const on = selectedCI.includes(c.id); const col = ciColors[c.color];
                      return (
                        <div key={c.id} onClick={() => toggleCI(c.id)} style={{ background: on ? col.bg : "var(--color-background-primary)", border: `${on ? "1.5px" : "0.5px"} solid ${on ? col.onBorder : "var(--color-border-tertiary)"}`, borderLeft: `4px solid ${on ? col.onBorder : col.border}`, borderRadius: "var(--border-radius-md)", padding: "10px 14px", cursor: "pointer", display: "flex", alignItems: "center", gap: 10, transition: "all 0.15s" }}>
                          <div style={{ width: 30, height: 30, borderRadius: "50%", background: col.bg, border: `1px solid ${on ? col.onBorder : col.border}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                            {on ? <i className="ti ti-check" style={{ fontSize: 15, color: col.icon }} aria-hidden></i> : <Icon name={c.icon} size={15} color={col.icon} />}
                          </div>
                          <span style={{ fontSize: 13, color: on ? col.text : "var(--color-text-primary)", fontWeight: on ? 500 : 400, lineHeight: 1.3 }}>{c.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <div style={{ marginTop: "1.5rem", display: "flex", gap: 10, justifyContent: "space-between", alignItems: "center" }}>
              <button onClick={() => setStep(1)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", fontSize: 13, background: "transparent", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                <i className="ti ti-arrow-left" style={{ fontSize: 13 }} aria-hidden></i> Retour
              </button>
              <button onClick={() => setStep(3)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 22px", fontSize: 14, fontWeight: 500, background: TEAL, color: "white", border: "none", borderRadius: "var(--border-radius-md)", cursor: "pointer" }}>
                Suivant <i className="ti ti-arrow-right" style={{ fontSize: 14 }} aria-hidden></i>
              </button>
            </div>
          </div>
        )}

        {/* STEP 3 — Médicaments / interactions */}
        {step === 3 && (
          <div>
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)", margin: "0 0 16px" }}>Traitements en cours du patient — sélectionnez pour dépister les <strong style={{ color: "var(--color-text-primary)" }}>interactions médicamenteuses</strong> :</p>
            {[
              { cat: "CI", title: "Associations contre-indiquées", color: "#E24B4A", bg: "#FCEBEB", txt: "#791F1F", border: "#F09595", desc: "→ la molécule sera exclue" },
              { cat: "warn", title: "Associations déconseillées", color: "#BA7517", bg: "#FAEEDA", txt: "#633806", border: "#FAC775", desc: "→ un avertissement sera affiché" },
            ].map(grp => (
              <div key={grp.cat} style={{ marginBottom: 16 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: grp.color, flexShrink: 0 }} />
                  <span style={{ fontSize: 11, fontWeight: 500, color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{grp.title}</span>
                  <span style={{ fontSize: 10, color: "var(--color-text-secondary)" }}>{grp.desc}</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 }}>
                  {medications.filter(m => m.cat === grp.cat).map(m => {
                    const on = selectedMeds.includes(m.id);
                    return (
                      <div key={m.id} onClick={() => toggleMed(m.id)} style={{ background: on ? grp.bg : "var(--color-background-primary)", border: `${on ? "1.5px" : "0.5px"} solid ${on ? grp.border : "var(--color-border-tertiary)"}`, borderLeft: `4px solid ${on ? grp.color : grp.border}`, borderRadius: "var(--border-radius-md)", padding: "9px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 9, transition: "all 0.15s" }}>
                        <div style={{ width: 26, height: 26, borderRadius: "50%", background: grp.bg, border: `1px solid ${on ? grp.color : grp.border}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <i className={`ti ${on ? "ti-check" : "ti-capsule"}`} style={{ fontSize: 13, color: grp.color }} aria-hidden></i>
                        </div>
                        <span style={{ fontSize: 12, color: on ? grp.txt : "var(--color-text-primary)", fontWeight: on ? 500 : 400, lineHeight: 1.3 }}>{m.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {selectedMeds.length === 0 && (
              <div style={{ marginTop: 4, padding: "8px 12px", background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-md)", fontSize: 12, color: "var(--color-text-secondary)", border: "0.5px solid var(--color-border-tertiary)", display: "flex", alignItems: "center", gap: 6 }}>
                <i className="ti ti-info-circle" style={{ fontSize: 14 }} aria-hidden></i> Aucun traitement en cours signalé
              </div>
            )}
            <div style={{ marginTop: "1.5rem", display: "flex", gap: 10, justifyContent: "space-between", alignItems: "center" }}>
              <button onClick={() => setStep(2)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", fontSize: 13, background: "transparent", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                <i className="ti ti-arrow-left" style={{ fontSize: 13 }} aria-hidden></i> Retour
              </button>
              <button onClick={handleSearch} style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 22px", fontSize: 14, fontWeight: 500, background: TEAL, color: "white", border: "none", borderRadius: "var(--border-radius-md)", cursor: "pointer" }}>
                <i className="ti ti-check" style={{ fontSize: 15 }} aria-hidden></i> Valider
              </button>
            </div>
          </div>
        )}

        {/* STEP 4 — Résultats */}
        {step === 4 && (
          <div>
            {results.length === 0 ? (
              <div style={{ padding: "2.5rem 1rem", textAlign: "center", background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-lg)", border: "0.5px solid var(--color-border-tertiary)" }}>
                <i className="ti ti-alert-triangle" style={{ fontSize: 36, color: "var(--color-text-secondary)" }}></i>
                <p style={{ marginTop: 14, color: "var(--color-text-secondary)", fontSize: 14, fontWeight: 500 }}>Aucun antidépresseur disponible avec ces critères</p>
                <p style={{ color: "var(--color-text-secondary)", fontSize: 12, margin: 0 }}>Envisager une orientation en psychiatrie</p>
              </div>
            ) : (
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, padding: "8px 12px", background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-md)", border: "0.5px solid var(--color-border-tertiary)" }}>
                  <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
                    <i className="ti ti-list-check" style={{ fontSize: 13, marginRight: 5 }} aria-hidden></i>
                    <strong style={{ color: "var(--color-text-primary)" }}>{results.length}</strong> molécule{results.length > 1 ? "s" : ""} — classée{results.length > 1 ? "s" : ""} par pertinence
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    {["frequent","moderee","rare"].map(f => { const fm = freqMeta[f]; return <span key={f} style={{ fontSize: 10, padding: "1px 7px", background: fm.bg, color: fm.color, border: `0.5px solid ${fm.border}`, borderRadius: "var(--border-radius-md)" }}>{fm.label}</span>; })}
                  </div>
                </div>

                {/* Légende des classes pharmacologiques (uniquement celles présentes) */}
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 14, padding: "8px 12px", background: "var(--color-background-primary)", borderRadius: "var(--border-radius-md)", border: "0.5px solid var(--color-border-tertiary)" }}>
                  <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--color-text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase" }}>Classes :</span>
                  {[...new Set(results.map(m => m.class))].map(cl => {
                    const c = classStyle[cl] || classStyle["ISRS"];
                    return (
                      <span key={cl} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--color-text-primary)" }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: c.accent, flexShrink: 0 }} />
                        {cl}
                      </span>
                    );
                  })}
                </div>

                {results.map((mol, idx) => {
                  const cls = classStyle[mol.class] || classStyle["ISRS"];
                  const isExpanded = expandedMol === mol.id;
                  const isTop = idx === 0;
                  return (
                    <div key={mol.id} style={{ marginBottom: 12, background: "var(--color-background-primary)", border: `0.5px solid ${isTop ? cls.accent : "var(--color-border-tertiary)"}`, borderLeft: `4px solid ${cls.accent}`, borderRadius: "var(--border-radius-lg)", overflow: "hidden" }}>
                      {/* header */}
                      <div style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 12, borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
                        <div style={{ width: 40, height: 40, borderRadius: "var(--border-radius-md)", background: cls.accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <span style={{ fontSize: 13, fontWeight: 500, color: "white", fontFamily: "var(--font-mono)", letterSpacing: "0.05em" }}>{mol.name.slice(0,2).toUpperCase()}</span>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 15, fontWeight: 500, color: "var(--color-text-primary)" }}>{mol.name}</span>
                            <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{mol.brand}</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 4, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 10, padding: "1px 7px", background: cls.bg, color: cls.color, border: `0.5px solid ${cls.border}`, borderRadius: "var(--border-radius-md)", fontFamily: "var(--font-mono)", fontWeight: 500 }}>{mol.class}</span>
                            <span style={{ fontSize: 10, padding: "1px 7px", background: mol.line === 1 ? "#E1F5EE" : "#FAEEDA", color: mol.line === 1 ? "#085041" : "#633806", border: `0.5px solid ${mol.line === 1 ? "#5DCAA5" : "#FAC775"}`, borderRadius: "var(--border-radius-md)", fontFamily: "var(--font-mono)" }}>LVL {mol.line}</span>
                            {isTop && <span style={{ fontSize: 10, padding: "1px 7px", background: cls.accent, color: "white", borderRadius: "var(--border-radius-md)", fontFamily: "var(--font-mono)" }}>★ TOP</span>}
                            {mol.matchedSymptoms.map(({ id, intensity }) => { const sym = symptoms.find(x => x.id === id); return sym ? <span key={id} style={{ fontSize: 10, padding: "1px 7px", background: intensityBg[intensity], color: intensityColors[intensity], border: `0.5px solid ${intensityColors[intensity]}`, borderRadius: "var(--border-radius-md)" }}>{sym.label} · {intensityLabels[intensity]}</span> : null; })}
                          </div>
                        </div>
                      </div>
                      {/* stats + effets */}
                      <div style={{ padding: "12px 14px", display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 16 }}>
                        <div>
                          <div style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: "var(--color-text-secondary)", marginBottom: 8, letterSpacing: "0.08em", textTransform: "uppercase" }}>Statistiques</div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                            {statMeta.map(s => <StatBar key={s.key} stat={s} value={s.key === "couverture" ? mol.dynamicCoverage : mol.stats[s.key]} accent={cls.accent} dynamic={s.key === "couverture"} max={3} />)}
                          </div>
                          <div style={{ marginTop: 10, paddingTop: 8, borderTop: "0.5px solid var(--color-border-tertiary)", display: "flex", alignItems: "center", gap: 6 }}>
                            <i className="ti ti-flask" style={{ fontSize: 11, color: "var(--color-text-secondary)" }} aria-hidden></i>
                            <span style={{ fontSize: 10, color: "var(--color-text-secondary)", fontFamily: "var(--font-mono)" }}>OR Cipriani 2018 :</span>
                            <span style={{ fontSize: 11, fontWeight: 500, color: cls.accent, fontFamily: "var(--font-mono)" }}>{mol.or_cipriani?.toFixed(2) ?? "—"}</span>
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: "var(--color-text-secondary)", marginBottom: 8, letterSpacing: "0.08em", textTransform: "uppercase" }}>Effets secondaires <span style={{ textTransform: "none", letterSpacing: 0 }}>· cliquer pour le détail</span></div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                            {mol.sideEffects.map((ef, i) => {
                              const fm = freqMeta[ef.freq];
                              const key = `${mol.id}-${i}`;
                              const isOpen = openEffect[key];
                              const clickable = !!ef.detail;
                              return (
                                <div
                                  key={i}
                                  onClick={clickable ? () => setOpenEffect(p => ({ ...p, [key]: !p[key] })) : undefined}
                                  style={{ display: "flex", alignItems: "center", gap: 4, padding: "3px 8px", background: isOpen ? fm.color : fm.bg, border: `0.5px solid ${fm.border}`, borderRadius: "var(--border-radius-md)", cursor: clickable ? "pointer" : "default" }}
                                >
                                  <Icon name={ef.icon} size={11} color={isOpen ? "white" : fm.color} />
                                  <span style={{ fontSize: 11, color: isOpen ? "white" : fm.color, lineHeight: 1.2 }}>{ef.label}</span>
                                  {clickable && <i className={`ti ${isOpen ? "ti-chevron-up" : "ti-info-circle"}`} style={{ fontSize: 10, color: isOpen ? "white" : fm.color, opacity: 0.7 }} aria-hidden></i>}
                                </div>
                              );
                            })}
                          </div>
                          {/* Detail of clicked effect */}
                          {mol.sideEffects.map((ef, i) => {
                            const key = `${mol.id}-${i}`;
                            if (!openEffect[key] || !ef.detail) return null;
                            const fm = freqMeta[ef.freq];
                            return (
                              <div key={`d${i}`} style={{ marginTop: 6, padding: "8px 10px", background: fm.bg, border: `0.5px solid ${fm.border}`, borderRadius: "var(--border-radius-md)" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
                                  <Icon name={ef.icon} size={11} color={fm.color} />
                                  <span style={{ fontSize: 11, fontWeight: 500, color: fm.color }}>{ef.label}</span>
                                  <span style={{ fontSize: 9, color: fm.color, opacity: 0.8, fontFamily: "var(--font-mono)" }}>{fm.label}</span>
                                </div>
                                <p style={{ fontSize: 11, color: "var(--color-text-primary)", margin: 0, lineHeight: 1.5 }}>{ef.detail}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      {/* warnings terrain + interactions */}
                      {(mol.warnings.length > 0 || mol.medWarnings.length > 0) && (
                        <div style={{ padding: "0 14px 10px", display: "flex", flexWrap: "wrap", gap: 5 }}>
                          {mol.warnings.map((w, i) => (
                            <div key={`t${i}`} style={{ display: "flex", alignItems: "center", gap: 5, padding: "3px 8px", background: "#FAEEDA", border: "0.5px solid #FAC775", borderRadius: "var(--border-radius-md)" }}>
                              <i className="ti ti-alert-triangle" style={{ fontSize: 11, color: "#BA7517" }} aria-hidden></i>
                              <span style={{ fontSize: 11, color: "#633806" }}>{w}</span>
                            </div>
                          ))}
                          {mol.medWarnings.map((m, i) => (
                            <div key={`m${i}`} style={{ display: "flex", alignItems: "center", gap: 5, padding: "3px 8px", background: "#EEEDFE", border: "0.5px solid #AFA9EC", borderRadius: "var(--border-radius-md)" }}>
                              <i className="ti ti-capsule" style={{ fontSize: 11, color: "#534AB7" }} aria-hidden></i>
                              <span style={{ fontSize: 11, color: "#3C3489" }}>Interaction : {medLabel(m).split(" (")[0]}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {/* toggle posologie */}
                      <div onClick={() => setExpandedMol(isExpanded ? null : mol.id)} style={{ borderTop: "0.5px solid var(--color-border-tertiary)", padding: "10px 14px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", background: isExpanded ? cls.bg : "var(--color-background-secondary)", transition: "background 0.15s" }}>
                        <span style={{ fontSize: 13, color: isExpanded ? cls.color : "var(--color-text-primary)", fontWeight: 500, display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ width: 26, height: 26, borderRadius: "var(--border-radius-md)", background: isExpanded ? cls.accent : cls.bg, border: `0.5px solid ${cls.border}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                            <i className="ti ti-prescription" style={{ fontSize: 15, color: isExpanded ? "white" : cls.color }} aria-hidden></i>
                          </span>
                          Posologie & notes cliniques
                        </span>
                        <div style={{ width: 22, height: 22, borderRadius: "50%", background: isExpanded ? cls.accent : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <i className={`ti ${isExpanded ? "ti-chevron-up" : "ti-chevron-down"}`} style={{ fontSize: 14, color: isExpanded ? "white" : "var(--color-text-secondary)" }} aria-hidden></i>
                        </div>
                      </div>
                      {isExpanded && (
                        <div style={{ padding: "14px", background: "var(--color-background-secondary)", borderTop: "0.5px solid var(--color-border-tertiary)", display: "flex", flexDirection: "column", gap: 10 }}>
                          <div style={{ background: "var(--color-background-primary)", borderRadius: "var(--border-radius-md)", padding: "12px", border: "0.5px solid var(--color-border-tertiary)", borderLeft: `3px solid ${cls.accent}` }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                              <i className="ti ti-stairs-up" style={{ fontSize: 14, color: cls.accent }} aria-hidden></i>
                              <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--color-text-secondary)", letterSpacing: "0.05em" }}>POSOLOGIE — cible {mol.dose}</span>
                            </div>
                            <p style={{ fontSize: 12, margin: 0, color: "var(--color-text-primary)", lineHeight: 1.5 }}>{mol.start}</p>
                          </div>
                          <div style={{ background: cls.bg, borderRadius: "var(--border-radius-md)", padding: "12px 14px", border: `0.5px solid ${cls.border}` }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                              <i className="ti ti-stethoscope" style={{ fontSize: 14, color: cls.color }} aria-hidden></i>
                              <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: cls.color, letterSpacing: "0.05em" }}>NOTE CLINIQUE</span>
                            </div>
                            <p style={{ fontSize: 13, color: "var(--color-text-primary)", margin: 0, lineHeight: 1.6 }}>{mol.notes}</p>
                          </div>

                          {mol.rcp && (mol.rcp.ci?.length > 0) && (
                            <RcpBlock icon="ti-ban" title="CONTRE-INDICATIONS" palette={rcpPalettes.ci}>
                              <KeywordList items={mol.rcp.ci} mode="list" textColor={rcpPalettes.ci.text} />
                            </RcpBlock>
                          )}

                          {mol.rcp && (mol.rcp.vigilance?.length > 0) && (
                            <RcpBlock icon="ti-eye-exclamation" title="POINTS DE VIGILANCE" palette={rcpPalettes.vigilance}>
                              <KeywordList items={mol.rcp.vigilance} mode="grid" bullet={rcpPalettes.vigilance.bullet} textColor={rcpPalettes.vigilance.text} />
                            </RcpBlock>
                          )}

                          {mol.rcp && mol.rcp.grossesse && (
                            <RcpBlock icon="ti-baby-carriage" title="GROSSESSE & ALLAITEMENT" palette={rcpPalettes.grossesse}>
                              <p style={{ fontSize: 12, color: rcpPalettes.grossesse.text, margin: 0, lineHeight: 1.6 }}>{mol.rcp.grossesse}</p>
                            </RcpBlock>
                          )}

                          {mol.rcp && mol.rcp.conduite && (
                            <div style={{ background: "var(--color-background-primary)", borderRadius: "var(--border-radius-md)", padding: "12px 14px", border: "0.5px solid var(--color-border-tertiary)" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                                <i className="ti ti-car" style={{ fontSize: 14, color: "var(--color-text-secondary)" }} aria-hidden></i>
                                <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--color-text-secondary)", letterSpacing: "0.05em" }}>CONDUITE & MACHINES</span>
                              </div>
                              <p style={{ fontSize: 12, color: "var(--color-text-primary)", margin: 0, lineHeight: 1.6 }}>{mol.rcp.conduite}</p>
                            </div>
                          )}

                          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, color: "var(--color-text-secondary)", fontFamily: "var(--font-mono)" }}>
                            <i className="ti ti-book-2" style={{ fontSize: 11 }} aria-hidden></i> {mol.source}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ marginTop: "1.25rem", padding: "12px 14px", background: "#FAEEDA", borderRadius: "var(--border-radius-md)", border: "0.5px solid #FAC775", lineHeight: 1.6 }}>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <i className="ti ti-shield-check" style={{ fontSize: 15, color: "#854F0B", flexShrink: 0, marginTop: 1 }} aria-hidden></i>
                <span style={{ fontSize: 12, color: "#633806", fontWeight: 500 }}>Aide à la décision — responsabilité du prescripteur</span>
              </div>
              <ul style={{ fontSize: 11, color: "#854F0B", margin: 0, paddingLeft: 16, lineHeight: 1.7 }}>
                <li>Ces recommandations ne remplacent pas le jugement clinique ni l'examen du patient.</li>
                <li>Vérifier les CI, interactions et posologies dans le RCP ou le Vidal avant toute prescription.</li>
                <li>Le prescripteur demeure seul responsable de ses décisions thérapeutiques.</li>
                <li>En cas de forme sévère, de comorbidités complexes ou d'échec, orienter vers la psychiatrie.</li>
              </ul>
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: "0.5px solid #FAC775", fontSize: 10, color: "#854F0B", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 4 }}>
                <span>Sources : RCP ANSM · Bourla & Ferreri · Cipriani et al. Lancet 2018</span>
                <span>AntiDepClic · Usage professionnel</span>
              </div>
            </div>

            <div style={{ marginTop: "1rem", display: "flex", gap: 8 }}>
              <button onClick={() => setStep(3)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", fontSize: 13, background: "transparent", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                <i className="ti ti-arrow-left" style={{ fontSize: 13 }} aria-hidden></i> Retour
              </button>
              <button onClick={reset} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", fontSize: 13, background: "transparent", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                <i className="ti ti-refresh" style={{ fontSize: 13 }} aria-hidden></i> Nouvelle recherche
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pied de page — bouton Sources */}
      <div style={{ borderTop: "0.5px solid var(--color-border-tertiary)", marginTop: 8, padding: "16px 1.25rem 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
        <button onClick={() => setShowSources(true)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 16px", fontSize: 12, background: "var(--color-background-secondary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
          <i className="ti ti-books" style={{ fontSize: 14 }} aria-hidden></i> Sources & méthodologie
        </button>
        <span style={{ fontSize: 10, color: "var(--color-text-secondary)", textAlign: "center" }}>AntiDepClic · Outil d'aide à la décision · Usage professionnel uniquement</span>
      </div>

      {/* Panneau Sources */}
      {showSources && (
        <div onClick={() => setShowSources(false)} style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, width: "100vw", height: "100vh", background: "#FFFFFF", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "5vh 16px", zIndex: 9999, overflowY: "auto" }}>
          <div onClick={e => e.stopPropagation()} style={{ background: "#FFFFFF", borderRadius: "var(--border-radius-lg)", maxWidth: 640, width: "100%", border: "1px solid #E2E0D8", boxShadow: "0 4px 24px rgba(0,0,0,0.08)", position: "relative", zIndex: 10000 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid #E2E0D8", position: "sticky", top: 0, background: "#FFFFFF", borderTopLeftRadius: "var(--border-radius-lg)", borderTopRightRadius: "var(--border-radius-lg)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <i className="ti ti-books" style={{ fontSize: 18, color: TEAL }} aria-hidden></i>
                <span style={{ fontSize: 15, fontWeight: 500, color: "#2B2A27" }}>Sources & méthodologie</span>
              </div>
              <button onClick={() => setShowSources(false)} style={{ width: 28, height: 28, borderRadius: "50%", border: "none", background: "#F1EFE8", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <i className="ti ti-x" style={{ fontSize: 15, color: "#5F5E5A" }} aria-hidden></i>
              </button>
            </div>
            <div style={{ padding: "18px 20px", background: "#FFFFFF", borderBottomLeftRadius: "var(--border-radius-lg)", borderBottomRightRadius: "var(--border-radius-lg)" }}>
              <p style={{ fontSize: 12, color: "#5F5E5A", margin: "0 0 16px", lineHeight: 1.6 }}>
                Les données cliniques proviennent des RCP officiels et de la littérature. Les scores comparatifs (sédation, effet anxiolytique, tolérance, demi-vie) sont adossés aux méta-analyses ci-dessous ; ils constituent une aide au raisonnement et non une mesure validée de la réponse individuelle.
              </p>
              {sourcesData.map((grp, gi) => (
                <div key={gi} style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 500, color: TEAL, marginBottom: 6, fontFamily: "var(--font-mono)", letterSpacing: "0.03em" }}>{grp.cat}</div>
                  {grp.intro && <p style={{ fontSize: 12, color: "#5F5E5A", margin: "0 0 8px", lineHeight: 1.55 }}>{grp.intro}</p>}
                  {grp.links && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                      {grp.links.map((lk, li) => (
                        <a key={li} href={lk.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: "#0F6E56", background: "#E1F5EE", border: "0.5px solid #5DCAA5", borderRadius: "var(--border-radius-md)", padding: "3px 9px", textDecoration: "none" }}>
                          <i className="ti ti-external-link" style={{ fontSize: 11 }} aria-hidden></i>{lk.label}
                        </a>
                      ))}
                    </div>
                  )}
                  {grp.items && (
                    <ul style={{ margin: 0, paddingLeft: 16, display: "flex", flexDirection: "column", gap: 6 }}>
                      {grp.items.map((it, ii) => (
                        <li key={ii} style={{ fontSize: 12, color: "#2B2A27", lineHeight: 1.55 }}>{it}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid #E2E0D8", fontSize: 11, color: "#5F5E5A", lineHeight: 1.6 }}>
                <strong style={{ color: "#2B2A27" }}>Limites.</strong> Il n'existe pas à ce jour de données d'efficacité validées molécule par molécule pour chaque symptôme. Le score MATCH suppose une efficacité maximale sur les symptômes couverts (hypothèse à interpréter avec prudence). L'intensité est cotée sur trois niveaux. Vérifier le RCP ou le Vidal avant toute prescription.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

