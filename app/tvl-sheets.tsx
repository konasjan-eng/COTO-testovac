"use client";

import { useState, type CSSProperties } from "react";
import { downloadFilledTvl, type SheetField } from "./tvl-pdf";

const base = "/COTO-testovac";
const parts = ["POUKÁZKA", "INVESTICE", "DOKLAD"];
function position(x: number, y: number, width: number, height: number): CSSProperties {
  return { left: `${100 * x / 595}%`, top: `${100 * y / 842}%`,
    width: `${100 * width / 595}%`, height: `${100 * height / 842}%` };
}

function SheetControls({ enlarged, onZoom }: { enlarged: boolean; onZoom: () => void }) {
  return <div className="tvl-sheet-navigation">
    <button type="button" onClick={() => window.print()}>Vytisknout A4 / uložit PDF</button>
    <button type="button" className="tvl-zoom" aria-pressed={enlarged} onClick={onZoom}>
      {enlarged ? "Celý list" : "Zvětšit"}
    </button>
  </div>;
}

export function OriginalTvlSheet() {
  const [enlarged, setEnlarged] = useState(false);
  return <div className={"tvl-sheet-view" + (enlarged ? " enlarged" : "")}>
    <SheetControls enlarged={enlarged} onZoom={() => setEnlarged(!enlarged)} />
    <img className="tvl-sheet-image" src={`${base}/tvl-original-2012.jpeg`}
      alt="Původní sken TVL se třemi díly POUKÁZKA, INVESTICE a DOKLAD" />
  </div>;
}

type FieldMode = "text" | "score" | "count" | "cell" | "digit";
type SheetSurvey = {
  code: string; title: string; variant: string; managerName?: string; order?: number;
  activationStamp: string; projects: { title: string; detail: string; unused: boolean }[];
};
type SheetResult = { surveyCode?: string; topicScores?: Record<string, number> };
type SheetDraft = {
  code: string; scores: number[]; symbols: string[];
  personal: { name: string; street: string; city: string; nationality: string; identity: string };
};
export function DigitalTvlSheet({ onManager, onParticipant, surveys, results, onOpenSurvey }: {
  onManager: (titles: string[]) => void; onParticipant: () => void;
  surveys: SheetSurvey[]; results: SheetResult[];
  onOpenSurvey: (code: string, draft: SheetDraft) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [pdfStatus, setPdfStatus] = useState("");
  const [selectedCode, setSelectedCode] = useState("");
  const selectedSurvey = surveys.find(survey => survey.code === selectedCode);
  function openSurvey(survey: SheetSurvey) {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 7).toUpperCase();
    const code = survey.code.slice(0, 10) + suffix;
    const next: Record<string, string> = {
      code: survey.variant + String(survey.order || 1).padStart(3, "0"),
      date: survey.activationStamp, manager: survey.managerName || "Správce průzkumu"
    };
    [...code].forEach((symbol, index) => { next["symbol-" + index] = symbol; });
    survey.projects.forEach((project, index) => { next["project-" + index] = project.unused ? "" : project.title; });
    setValues(next); setSelectedCode(survey.code); setPdfStatus("");
  }
  function continueSurvey() {
    const code = Array.from({ length: 17 }, (_, n) => values["symbol-" + n] || "").join("");
    if (!/^[A-Z0-9]{17}$/.test(code)) { setPdfStatus("Identifikační kód musí mít 17 písmen nebo číslic."); return; }
    const scores = [0, 1, 2].map(n => Number(values["score-" + n] || 0));
    if (selectedSurvey?.projects.some((project, n) => !project.unused && !scores[n])) {
      setPdfStatus("Ohodnoť každý použitý návrh číslem 1 až 9."); return;
    }
    onOpenSurvey(selectedCode, {
      code, scores, symbols: [17, 18, 19, 20].map(n => values["symbol-" + n] || ""),
      personal: { name: values["personal-0"] || "", street: values["personal-1"] || "",
        city: values["personal-2"] || "", nationality: values["personal-3"] || "",
        identity: Array.from({ length: 10 }, (_, n) => values["identity-" + n] || "").join("") }
    });
  }
  const fields: SheetField[] = [];
  const [enlarged, setEnlarged] = useState(false);
  function field(key: string, label: string, x: number, y: number, w: number, h: number, mode: FieldMode = "text") {
    const value = values[key] || "";
    fields.push({ x, y, w, h, value, centered: mode === "cell" || mode === "digit" });
    return <span key={`${key}-${y}`} className={"tvl-sheet-entry " + (mode === "cell" || mode === "digit" ? "cell" : "")}
      style={position(x, y, w, h)}>
      <input className="tvl-entry-input" aria-label={label} autoComplete="off"
        inputMode={mode === "score" || mode === "count" || mode === "digit" ? "numeric" : "text"}
        maxLength={mode === "score" || mode === "cell" || mode === "digit" ? 1 : mode === "count" ? 6 : 160}
        value={value} readOnly={!!selectedCode && (key.startsWith("project-") || ["code", "date", "manager"].includes(key))} onChange={event => {
          let next = event.target.value;
          if (mode === "score" && !/^[1-9]?$/.test(next)) return;
          if ((mode === "count" || mode === "digit") && !/^\d*$/.test(next)) return;
          if (mode === "cell") next = next.toUpperCase();
          setValues(old => ({ ...old, [key]: next }));
        }} />
      <span className="tvl-sheet-print-value" aria-hidden="true">{value}</span>
    </span>;
  }
  return <div className={"tvl-sheet-view" + (enlarged ? " enlarged" : "")}>
    <SheetControls enlarged={enlarged} onZoom={() => setEnlarged(!enlarged)} />
    <div className="tvl-sheet-workflow">
      <button type="button" onClick={async () => {
        setPdfStatus("Připravuji PDF…");
        try { await downloadFilledTvl(`${base}/tvl-digitalni-a4.svg`, fields); setPdfStatus("PDF je připravené ke stažení a tisku."); }
        catch { setPdfStatus("PDF se nepodařilo vytvořit. Zkus znovu nebo použij tisk."); }
      }}>Stáhnout vyplněné PDF</button>
    </div>
    <p role="status" className="tvl-sheet-note">{pdfStatus}</p>
    <div className="tvl-sheet-surveys">
      <h2>Seznam průzkumů a návrhů</h2>
      <p>Vyber průzkum, přiděl návrhům body 1–9 přímo v TVL a pokračuj k potvrzení.</p>
      <p>Seznam a výsledky jsou uložené v tomto prohlížeči.</p>
      {surveys.length === 0 && <p>Zatím není uložen žádný potvrzený průzkum. Nový založíš v práci správce.</p>}
      {surveys.map(survey => <article key={survey.code}>
        <strong>{survey.managerName || "Správce průzkumu"} · {survey.code}</strong>
        <ul>{survey.projects.map((project, n) => {
          if (project.unused) return null;
          const scores = results.map(row => row.topicScores?.[survey.code + ":" + n]).filter((score): score is number => score !== undefined);
          return <li key={n}>{project.title} · {scores.length} hodnocení · součet {scores.reduce((a, b) => a + b, 0)}</li>;
        })}</ul>
        <button type="button" onClick={() => openSurvey(survey)}>{selectedCode === survey.code ? "Znovu načíst TVL" : "Otevřít TVL pro hodnocení"}</button>
      </article>)}
      {selectedSurvey && <p role="status">Vybraný průzkum {selectedSurvey.code}. Návrhy jsou v listu připravené k hodnocení.</p>}
      {selectedSurvey && <button type="button" onClick={() => { setSelectedCode(""); setValues({}); setPdfStatus(""); }}>Nový prázdný TVL</button>}
    </div>
    <p className="tvl-sheet-note">Vyplň pole přímo v listu. Tisk obsahuje zadané údaje. Návrhy lze přenést do práce správce.</p>
    <div className="tvl-digital-sheet">
      <img className="tvl-sheet-image" src={`${base}/tvl-digitalni-a4.svg`}
        alt="Digitální TVL na jednom listu A4 se třemi díly POUKÁZKA, INVESTICE a DOKLAD" />
      {parts.map((part, index) => {
        const offset = index * 273;
        return <div key={part}>
          {field("code", `Kód použité varianty COTO, ${part}`, 24, 31 + offset, 86, 13)}
          {field("date", `Datum prvního vložení, ${part}`, 284, 31 + offset, 132, 13)}
          {field("copies", `Počet odeslaných kopií, ${part}`, 427, 31 + offset, 140, 13, "count")}
          {Array.from({ length: 2 }, (_, n) => field(`party-${n}`, `Číslo strany ${n + 1}, ${part}`, 149 + n * 15, 54 + offset, 13, 13, "digit"))}
          {Array.from({ length: 5 }, (_, n) => field(`candidate-${n}`, `Číslice kandidáta ${n + 1}, ${part}`, 164 + n * 14.8, 76 + offset, 13, 13, "digit"))}
          {Array.from({ length: 21 }, (_, n) => field(`symbol-${n}`, n < 17 ? `Identifikační kód tiskopisu, znak ${n + 1}, ${part}` : `Volitelný symbol ${n - 16}, ${part}`, 24 + n * 214 / 21, 120 + offset, 8.5, 15, "cell"))}
          {field("manager", `Správce průzkumu, ${part}`, 25, 211 + offset, 72, 12)}
          {field("activation", `Datum a čas aktivace TVL, ${part}`, 105, 164 + offset, 126, 12)}
          {field("signature", `Podpis obsluhy, ${part}`, 155, 175 + offset, 77, 12)}
          {field("stamp", `Časové razítko, ${part}`, 105, 209 + offset, 126, 13)}
          {Array.from({ length: 3 }, (_, row) => <div key={row}>
            {field(`project-${row}`, `Návrh ${row + 1}, ${part}`, 288, 79 + offset + row * 19, 245, 16)}
            {field(`score-${row}`, `Hodnocení návrhu ${row + 1}, ${part}`, 535, 79 + offset + row * 19, 28, 16, "score")}
          </div>)}
          {index === 0 && <>
            {["Jméno a příjmení", "Ulice / část obce", "Obec / PSČ", "Národnost"].map((label, n) =>
              field(`personal-${n}`, label, 376, 146 + n * 14, 136, 10))}
            {Array.from({ length: 10 }, (_, n) => field(`identity-${n}`, `Číslice RČ ${n + 1}`, 312 + n * 12, 216, 10, 9, "digit"))}
          </>}
        </div>;
      })}
    </div>
    <div className="tvl-sheet-workflow">
      {selectedSurvey && <button type="button" onClick={continueSurvey}>Pokračovat k potvrzení hodnocení</button>}
      <button type="button" onClick={() => onManager([0, 1, 2].map(n => values[`project-${n}`] || ""))}>
        Přenést návrhy do práce správce
      </button>
      <button type="button" onClick={onParticipant}>Práce účastníka · seznam správců</button>
    </div>
  </div>;
}
