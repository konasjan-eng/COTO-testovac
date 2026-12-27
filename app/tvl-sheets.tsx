"use client";

import { useState, type CSSProperties } from "react";

const base = "/COTO-testovac";
const parts = ["POUKÁZKA", "INVESTICE", "DOKLAD"];

function position(x: number, y: number, width: number, height: number): CSSProperties {
  return {
    left: `${100 * x / 595}%`,
    top: `${100 * y / 842}%`,
    width: `${100 * width / 595}%`,
    height: `${100 * height / 842}%`,
  };
}

export function OriginalTvlSheet() {
  const [page, setPage] = useState(1);
  return (
    <div className="tvl-sheet-view">
      <div className="tvl-sheet-navigation" aria-label="Strany originálu">
        <button type="button" aria-pressed={page === 1} onClick={() => setPage(1)}>Strana 1</button>
        <button type="button" aria-pressed={page === 2} onClick={() => setPage(2)}>Strana 2</button>
      </div>
      <img className="tvl-sheet-image" src={`${base}/tvl-original-2012-${page}.png`}
        alt={`Sken originálu TVL z roku 2012, strana ${page} ze 2`} />
    </div>
  );
}

export function DigitalTvlSheet() {
  const [values, setValues] = useState<Record<string, string>>({});
  function field(key: string, label: string, x: number, y: number, w: number, h: number, mode: "text" | "score" | "count" = "text") {
    return <input key={`${key}-${y}`} className="tvl-sheet-field"
      style={position(x, y, w, h)} aria-label={label}
      inputMode={mode === "text" ? "text" : "numeric"} maxLength={mode === "score" ? 1 : mode === "count" ? 6 : 100}
      value={values[key] || ""}
      onChange={event => {
        const value = event.target.value;
        if (mode === "score" && value && !/^[1-9]$/.test(value)) return;
        if (mode === "count" && !/^\d*$/.test(value)) return;
        setValues(old => ({ ...old, [key]: value }));
      }} />;
  }
  return (
    <div className="tvl-sheet-view">
      <p className="tvl-sheet-note">Zkušební vyplnění náhledu. Údaje zůstávají jen v tomto otevřeném listu.</p>
      <div className="tvl-digital-sheet">
        <img className="tvl-sheet-image" src={`${base}/tvl-digitalni-a4.png`}
          alt="Digitální TVL na jednom listu A4 se třemi díly POUKÁZKA, INVESTICE a DOKLAD" />
        {parts.map((part, index) => {
          const offset = index * 273;
          return <div key={part}>
            {field("code", `Kód použité varianty COTO, ${part}`, 15, 26 + offset, 97, 14)}
            {field("date", `Datum prvního vložení, ${part}`, 263, 26 + offset, 114, 14)}
            {field("copies", `Počet odeslaných kopií, ${part}`, 382, 26 + offset, 198, 14, "count")}
            {Array.from({ length: 3 }, (_, row) => <div key={row}>
              {field(`project-${row}`, `Návrh ${row + 1}, ${part}`, 288, 84 + offset + row * 20, 260, 16)}
              {field(`score-${row}`, `Hodnocení návrhu ${row + 1}, ${part}`, 552, 84 + offset + row * 20, 27, 16, "score")}
            </div>)}
          </div>;
        })}
      </div>
    </div>
  );
}
