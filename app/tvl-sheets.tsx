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
export function DigitalTvlSheet({ onManager, onParticipant }: {
  onManager: (titles: string[]) => void; onParticipant: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [pdfStatus, setPdfStatus] = useState("");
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
        value={value} onChange={event => {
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
        try { await downloadFilledTvl(`${base}/tvl-digitalni-a4.png`, fields); setPdfStatus("PDF je připravené ke stažení a tisku."); }
        catch { setPdfStatus("PDF se nepodařilo vytvořit. Zkus znovu nebo použij tisk."); }
      }}>Stáhnout vyplněné PDF</button>
    </div>
    <p role="status" className="tvl-sheet-note">{pdfStatus}</p>
    <p className="tvl-sheet-note">Vyplň pole přímo v listu. Tisk obsahuje zadané údaje. Návrhy lze přenést do práce správce.</p>
    <div className="tvl-digital-sheet">
      <img className="tvl-sheet-image" src={`${base}/tvl-digitalni-a4.png`}
        alt="Digitální TVL na jednom listu A4 se třemi díly POUKÁZKA, INVESTICE a DOKLAD" />
      {parts.map((part, index) => {
        const offset = index * 273;
        return <div key={part}>
          {field("code", `Kód použité varianty COTO, ${part}`, 24, 31 + offset, 86, 13)}
          {field("date", `Datum prvního vložení, ${part}`, 284, 31 + offset, 132, 13)}
          {field("copies", `Počet odeslaných kopií, ${part}`, 427, 31 + offset, 140, 13, "count")}
          {Array.from({ length: 2 }, (_, n) => field(`party-${n}`, `Číslo strany ${n + 1}, ${part}`, 149 + n * 15, 54 + offset, 13, 13, "digit"))}
          {Array.from({ length: 5 }, (_, n) => field(`candidate-${n}`, `Číslice kandidáta ${n + 1}, ${part}`, 164 + n * 14.8, 76 + offset, 13, 13, "digit"))}
          {Array.from({ length: 21 }, (_, n) => field(`symbol-${n}`, `Znak identifikátoru ${n + 1}, ${part}`, 24 + n * 214 / 21, 120 + offset, 8.5, 15, "cell"))}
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
      <button type="button" onClick={() => onManager([0, 1, 2].map(n => values[`project-${n}`] || ""))}>
        Přenést návrhy do práce správce
      </button>
      <button type="button" onClick={onParticipant}>Práce účastníka · seznam správců</button>
    </div>
  </div>;
}
