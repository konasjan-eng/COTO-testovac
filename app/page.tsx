"use client";

import { DigitalTvlSheet, OriginalTvlSheet } from "./tvl-sheets";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode, type KeyboardEvent } from "react";

type Project = { title: string; detail: string; unused: boolean };
type SectionKind = "voucher" | "investment" | "receipt";
type EntryStage =
  | "icon"
  | "logo"
  | "purpose"
  | "roles"
  | "ares"
  | "variants"
  | "app"
  | "dashboard"
  | "readonly"
  | "copy-source"
  | "tvl-sample"
  | "tvl-original"
  | "manager-list"
  | "manager-rows"
  | "participant-preview"
  | "tour";
type VariantCode = "PN" | "VL" | "PP" | "VT";
type ConfirmedSurvey = {
  title: string;
  period: string;
  code: string;
  variant: VariantCode;
  projects: Project[];
  validFrom: string;
  validTo: string;
  activationStamp: string;
  managerId?: string;
  managerName?: string;
  maskedAccount?: string;
  order?: number;
  rootTopic?: string;
};
type ResultRow = { topic: string; personalCode: string; stamp: string; score: number; surveyCode?: string; topicScores?: Record<string, number> };
const LOCAL_DIRECTORY = "coto-local-directory-v1";
const LOCAL_RESULTS = "coto-local-results-v1";
const LOCAL_COPY_LIMIT = "coto-local-copy-limit-v1";
const maskValue = (value: string) => value.length > 4 ? "••••" + value.slice(-4) : "••••";
const topicKey = (survey: ConfirmedSurvey, index: number) => survey.rootTopic || survey.code + ":" + index;
function readLocal<T>(key: string, fallback: T): T {
  try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; }
  catch { return fallback; }
}
function writeLocal(key: string, value: unknown): boolean {
  try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}
type PersonalData = {
  name: string;
  street: string;
  city: string;
  nationality: string;
  identity: string;
};

type AresSubject = {
  ico?: string;
  obchodniJmeno?: string;
  sidlo?: { textovaAdresa?: string };
};

type ManagerVerificationStatus = "idle" | "checking" | "success" | "error";

const ARES_SUBJECT_URL =
  "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty";

const OLD_ARES_INSTRUCTIONS =
  "Zadej IČO a samostatný účet na propagaci.\n\n1. Kontrola IČO správce v ARES a v bankovní identitě proběhne automaticky.\n2. Na chybné či neexistující IČO nebo účet upozorní hláška.\n3. Takto ověřenému správci se jeho identita zobrazí ihned v otevřené pracovní šabloně. Správce může pod identitu v okně A doplnit logo své firmy; obec vloží lvíčka.";

function hasValidIcoChecksum(value: string) {
  if (!/^\d{8}$/.test(value)) return false;
  const sum = value
    .slice(0, 7)
    .split("")
    .reduce((total, digit, index) => total + Number(digit) * (8 - index), 0);
  return Number(value[7]) === (11 - (sum % 11)) % 10;
}

function hasValidCzechAccount(value: string) {
  const normalized = value.replace(/\s/g, "");
  const match = normalized.match(/^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/);
  if (!match) return false;

  const [, prefix = "", number] = match;
  const isValidPart = (part: string, weights: number[]) => {
    const digits = part.padStart(weights.length, "0").split("").map(Number);
    return digits.reduce((sum, digit, index) => sum + digit * weights[index], 0) % 11 === 0;
  };

  const prefixValid =
    !prefix || isValidPart(prefix, [10, 5, 8, 4, 2, 1]);
  return prefixValid && isValidPart(number, [6, 3, 7, 9, 10, 5, 8, 4, 2, 1]);
}

const variantOptions: { code: VariantCode; name: string; description: string }[] = [
  { code: "PN", name: "Průzkum názorů", description: "Náměty, otázky a jejich podpora" },
  { code: "VL", name: "Vyber lepší", description: "Porovnání dvou nebo více možností" },
  { code: "PP", name: "Podpora projektu", description: "Podpora konkrétního projektu" },
  { code: "VT", name: "Volební tombola", description: "Výběr lidí spojených s řešením" },
];

const variantHelpKeys: Record<VariantCode, keyof EditableCopy> = {
  PN: "variantPN",
  VL: "variantVL",
  PP: "variantPP",
  VT: "variantVT",
};

const screenSteps = [
  "Ikona COTO",
  "Originální logo",
  "Cíl a filosofie",
  "Volba role",
  "Ověření správce",
  "Výběr varianty",
  "Živá šablona",
  "Celý TVL",
  "Přehled správce",
  "Průchod účastníka",
];

const initialProjects: Project[] = [
  { title: "", detail: "", unused: false },
  { title: "", detail: "", unused: false },
  { title: "", detail: "", unused: false },
];

const emptyPersonal: PersonalData = {
  name: "",
  street: "",
  city: "",
  nationality: "",
  identity: "",
};

const PURPOSE_STORAGE_KEY = "coto-purpose-text-2026-09-29";
const SCREEN_COPY_STORAGE_KEY = "coto-screen-copy-2026-09-30-v2";
const EDITABLE_COPY_STORAGE_KEY = "coto-editable-copy-2026-09-30";
const TVL_LAYOUT_STORAGE_KEY = "coto-tvl-layout-2026-09-30";
const TVL_LAYOUT_VERSION = 3;

const publicLabel = (value: string) =>
  value.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();

const defaultScreenCopy: Record<number, string> = {
  1: `PRŮZKUM NÁZORŮ COTO je prvním nástrojem pro řízení populace „zdola“.

a) Vyzkoušej sám cestu, jak se z „davu“ vytváří vláda rozumných lidí. Najdi problém a navrhni řešení – jiná cesta není a nikdy nebyla.
b) Kopírováním užitečných návrhů zvětšíš tlak na řešení problémů – v obci a okolí.
c) Od nápadů lidí v obcích (firmách, spolcích) vede cesta k řešení společných i společenských zájmů.
d) Struktura COTO ti umožňuje ANONYMNÍ kontrolu, kam tvá podpora opravdu došla.

Vyzkoušej – a uvidíš, že zkratka „tvl“ má sílu změnit svět – „Třídílný Volební List“, propojený shodným kódem vrací podíl na řízení událostí do rukou účastníka.
…geniální řešení bývají prostá…`,
  2: 'Název pro řízení "zdola" začíná "hezky, česky" - pochopením /lomítka v názvu.\nNepochopený vtip odradí pitomce a lenochy, PRŮZKUM VLASTNÍCH I CIZÍCH NÁZORŮ můžeme sdílet kopírováním - a zvětšovat tlak na řešení.\nÚČASTNÍCI asi jen vyplní hodnocení nápadů, které považují za potřebné.\nSPRÁVCI jsou ti, kdo už s řízením (sebe, rodiny, firmy, obce či kraje) zkušenost - a tím i nápady mají.\nStruktura COTO umožňuje anonymní kontrolu, kam tvá podpora opravdu došla.\nVyzkoušej - a uvidíš',
  3: "Text cíle a filosofie můžeš upravit vpravo; změna se ihned ukáže vlevo.",
  4: "COTO vrací výsledky do nejmenších správních a společenských celků, kde téma vzniklo.",
  5: "Zadej IČO a samostatný účet na propagaci.",
  6: "Najetím kurzorem nebo prvním dotykem zobrazíš popis varianty. Kliknutím nebo druhým dotykem ji vybereš.",
  7: "Nejdřív vyber průzkum, potom hodnotu zkušeností správce a nakonec týden. Pak vyplň jeden až tři návrhy; nepoužité řádky označ křížkem.",
  8: "Zkontroluj celý třídílný TVL na jedné A4. Rozměry můžeš doladit vpravo.",
  9: "Do řádku každého TVL se vrací pouze statistický součet.",
  10: "Vyber správce, ohodnoť každý použitý návrh 1–9 body a odešli svůj TVL.",
};

const defaultVoucherHelp =
  "Toto místo pod dílem POUKÁZKA je vyhrazené pro nápovědu tiskové verze COTO pro účastníka. Text doplníme po kontrole šablon.";

type EditableCopy = {
  roleSummary: string;
  managerChoice: string;
  managerHelp: string;
  participantChoice: string;
  participantHelp: string;
  aresHeading: string;
  aresInstructions: string;
  verifiedManager: string;
  copySurveyLabel: string;
  variantPN: string;
  variantVL: string;
  variantPP: string;
  variantVT: string;
  managerListLabel: string;
  surveyChoiceLabel: string;
  surveyChoiceHelp: string;
  managerExperienceLabel: string;
  managerExperienceHelp: string;
  surveyWeekLabel: string;
  surveyWeekHelp: string;
  copyCountHelp: string;
  screen7Guide: string;
  timestampPurpose: string;
  printedIdentityHelp: string;
};

const defaultEditableCopy: EditableCopy = {
  roleSummary: `Nástrojem SPRÁVCE je trojice šablon TVL, počítač se skenerem, tiskárnou a internetem. A hlavně má správce schopnost najít problém v komunikaci a nabídnout důvěryhodnou cestu k řešení = kontrolovanou také „zdola“, vlastní aktivitou.
Kopírováním dobrých návrhů roste i tlak na řešení v příslušné oblasti správních celků.

ÚČASTNÍKŮM postačí pro vyzkoušení aplikace COTO otevření v mobilu nebo v počítači.
Zobrazení tří šablon TVL je nabídkou pro vyzkoušení.
Někomu k aktivitě pomůže český přístup k jazyku – je o tom, jak „lomítko“ mění ovce na berany…`,
  managerHelp: "Jako správce založíš průzkum, vyplníš živou šablonu a po kontrole ji uzamkneš.",
  managerChoice: "IČO v systému ARES a samostatný Účet na propagaci ti potvrdí schopnost nabízet řešení otázek a potřebných projektů.",
  participantChoice: "Vyber v seznamu správce a průzkumy vhodné pro tvou podporu.",
  participantHelp: "Řešení podpoříš odesláním svého hodnocení. Poslat přátelům odkaz na šikovné projekty tě asi napadne. Velikost podpory stejného průzkumu donutí správce jednat – a také mu umožní vhodná řešení realizovat s doložitelnou podporou fyzických účastníků průzkumu. Anonymizér v trojici šablon listu TVL řeší vše… tvl… neke…",
  aresHeading: "Ověření identity správce v systému ARES včetně samostatného účtu na propagaci (obce, firmy apod.) průzkumů COTO",
  aresInstructions: "Zadej IČO a samostatný účet na propagaci.\n\n1. IČO se automaticky zkontroluje ve veřejném systému ARES.\n2. Účet na propagaci se zkontroluje podle českého formátu a bankovního kontrolního součtu. Jeho majitele potvrdí bankovní prostředí při připojení účtu.\n3. Na chybné nebo neexistující IČO či neplatné číslo účtu upozorní hláška.\n4. Ověřená identita správce se ihned přenese do okna A. Správce může pod ni doplnit logo své firmy; obec vloží lvíčka.",
  verifiedManager: "Ověřený správce",
  copySurveyLabel: "Vlož kód jiného průzkumu stejné varianty",
  variantPN: "Zapiš název problému nebo potřebu obce či společnosti. Pokud můžeš, přidej stručný návrh řešení. Můžeš nabídnout i odložený projekt a požádat o jeho finanční podporu. Finanční podpora s číslem bankovní transakce patří do varianty PP.",
  variantVL: "Vyber lepší ze dvou nebo tří možností. Každé možnosti přiděl hodnocení od 1 do 9.",
  variantPP: "V seznamu správců vyber projekt, který chceš podpořit. S vlastním IČO a účtem na propagaci můžeš jako správce nabídnout svůj projekt. Pro zkoušku bankovní kontroly vyber organizaci s transparentním účtem. Do POUKÁZKY zapiš číslo transakce místo rodného čísla. Po připojení bankovních zdrojů má DOKLAD v okně C uvést název organizace a banky a doložené datum a minutu odepsání a připsání. Časové razítko a osobní kód mají umožnit dohledání odeslaného TVL. Bankovní ověření a dohledání na účtu správce se připravují.",
  variantVT: "Připravovaný předvolební průzkum má nabídnout dva abecední seznamy. První obsahuje volební subjekty a druhý všechny kandidáty. Účastník uvede číslo jednoho volebního subjektu, číslo kandidáta na premiéra a čísla tří kandidátů, kterým důvěřuje. Součty mají poskytnout podklad pro návrh pravidel sestavování vlády.",
  managerListLabel: "Seznam správců pro účastníka",
  surveyChoiceLabel: "Průzkum názorů a řešení",
  surveyChoiceHelp: "Nejdřív otevři nabídku a vyber PN, VL, PP nebo VT. Označení kódu se zobrazí až po výběru.",
  managerExperienceLabel: "Hodnota zkušeností správce",
  managerExperienceHelp: "1 = 20–39 let, 2 = 40–59 let, 3 = 60–89 let. V tiskopisu se zobrazí pouze zvolená číslice 1–3.",
  surveyWeekLabel: "Týden průzkumu pro kódy VL a VT",
  surveyWeekHelp: "VL = Vyber lepší = referendum pod jiným názvem. VT = Volební tombola = průzkum emocí před volbami. Průzkum trvá od pondělí do neděle do 24:00. Nejdřív vyber kód, potom týden.",
  copyCountHelp: "Jde jen o orientační počet, který upozorňuje na zájem o průzkum. Jinému správci kliknutí otevře seznam variant. Stejná varianta se zvýrazní a otevře původní TVL ke čtení. Vybraný návrh se přenese do nové šablony. U variace se zobrazí původní kód a časové razítko kopie.",
  screen7Guide: "1. Nejdřív vyber průzkum; označení kódu se ukáže až potom.\n2. Vyber hodnotu zkušeností správce 1–3 a následně týden průzkumu.\n3. Vyplň jeden až tři návrhy potřeb nebo řešení otázek; nepoužité řádky označ křížkem.",
  timestampPurpose: "Zamkne editaci a uloží průzkum do seznamů s výsledky v prostředí účtu na propagaci. Pomáhá také rychleji vyhledat aktivity účastníků.",
  printedIdentityHelp: "U variant VL a VT vyplňují účastníci tištěné listy osobně po ztotožnění. První díl si ponechají, druhé dva vhodí do urny.",
};

type TvlLayout = {
  voucher: number;
  investment: number;
  cRow: number;
  windowD: number;
  identityRow: number;
};

const defaultTvlLayout: TvlLayout = {
  voucher: 38.5,
  investment: 27,
  cRow: 26,
  windowD: 35,
  identityRow: 17,
};

const previousPurposeText = `Cílem PRŮZKUMU NÁZORŮ aplikací COTO – v internetové i tištěné verzi je obnovení důvěry v hodnotu hlasu voliče.

Aplikace COTO (Co/dáš a To/máš) mění formu průzkumů a zavedených volebních nástrojů na průkazný, anonymně kontrolovatelný proces – každým účastníkem průzkumu (!!!).

Třídílný Volební List (TVL ….řeší vše……..tvl!!!) umožňuje jednoduchou komunikaci užitím čtyř variant aplikace COTO, každá zpracovává hlavní potřeby řešení a řízení společných i společenských témat. Shodný kód na trojici šablon + „časové razítko“ usnadňují vyhledávání svých TVL v množině správců a průzkumů, které můžeme podpořit svým hodnocením… aplikací v mobilu.

Dobré průzkumy sdílením a kopírováním dobrých návrhů, projektů… posilují množinu lidí a obcí se stejnou problematikou… a donutí vládu problém řešit „zdola“, od nápadů jednotlivců.`;

const defaultPurposeText = `Cílem Průzkumu názorů aplikací COTO – v internetové i v tištěné verzi je obnovení důvěry v hodnotu hlasu voliče.

Aplikace COTO (Co/dáš a To/máš) mění formu průzkumů a zavedených volebních nástrojů na právně průkazný, anonymně kontrolovatelný = dohledatelný proces každým účastníkem průzkumu (!!!).

Třídílný Volební List (TVL ….řeší vše……..tvl!!!) Shodný kód na trojici šablon + „časové razítko“ potvrzují vliv osobních aktivit na řešení problémů ve společnosti. Správcem vytištěný průzkum COTO (v obci, firmě..) je účetní i právní formou referenda. První ze tří šablon TVL (s adresou účastníka) zůstává v osobní databázi před odesláním.

Sdílení a kopírování dobrých návrhů, oprav či projektů zvětšuje množinu lidí a obcí se stejnou problematikou… a donutí vládu problém řešit „zdola“, od nejmenších správních celků - obcí, spolků i živnostníků.`;

const purposeHighlights = [
  ["PRŮZKUMU NÁZORŮ aplikací COTO", "purpose-red"],
  ["právně průkazný, anonymně kontrolovatelný = dohledatelný proces", "purpose-green"],
  ["průkazný, anonymně kontrolovatelný proces", "purpose-green"],
  ["každým účastníkem průzkumu (!!!)", "purpose-red"],
  ["obnovení důvěry", "purpose-blue"],
  ["v hodnotu hlasu voliče", "purpose-blue"],
  ["Třídílný Volební List", "purpose-red"],
  ["Co/dáš a To/máš", "purpose-green"],
  ["Shodný kód", "purpose-blue"],
  ["časové razítko", "purpose-blue"],
  ["zdola", "purpose-red"],
] as const;

function renderPurposeText(text: string) {
  const escaped = purposeHighlights
    .map(([phrase]) => phrase)
    .sort((a, b) => b.length - a.length)
    .map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const matcher = new RegExp(`(${escaped.join("|")})`, "gi");

  return text.split(matcher).map((part, index) => {
    const highlighted = purposeHighlights.find(
      ([phrase]) => phrase.toLocaleLowerCase("cs-CZ") === part.toLocaleLowerCase("cs-CZ"),
    );
    if (!highlighted) return part;
    return <strong className={highlighted[1]} key={part + index}>{part}</strong>;
  });
}

function toIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function buildWeekOptions() {
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  const distance = (8 - monday.getDay()) % 7;
  monday.setDate(monday.getDate() + distance);
  return Array.from({ length: 6 }, (_, index) => {
    const start = new Date(monday);
    start.setDate(start.getDate() + index * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return {
      start: toIsoDate(start),
      label:
        start.toLocaleDateString("cs-CZ") +
        " – " +
        end.toLocaleDateString("cs-CZ"),
    };
  });
}

function ResultsJourney({
  scoreTotal,
  linkedTvlCount = 1,
}: {
  scoreTotal?: number;
  linkedTvlCount?: number;
}) {
  return (
    <section className="results-journey" aria-label="Cesta tématu a návrat výsledku">
      <p className="eyebrow">CESTA TÉMATU A VÝSLEDKU</p>
      <div className="journey-steps">
        {["Návrh", "Posílení", "Kopírování", "Sčítání", "Řešení"].map(
          (step, index) => (
            <div key={step}>
              <span>{index + 1}</span>
              <b>{step}</b>
            </div>
          ),
        )}
      </div>
      <p>
        Shodné projekty se spojují napříč správci. Součtový výsledek se vrací
        správci i do každého původního nebo zkopírovaného TVL. Vrací se pouze
        statistický součet, ne názvy témat ani osobní údaje. Právě je
        propojeno {linkedTvlCount} {linkedTvlCount === 1 ? "použité TVL" : "použitých TVL"};
        na všech se načte shodný výsledek a ukáže, na které úrovni má vzniklý
        tlak dostat řešení.
      </p>
      {typeof scoreTotal === "number" && (
        <strong className="returned-total">
          Zkušební součet právě vloženého TVL: {scoreTotal} bodů
        </strong>
      )}
    </section>
  );
}

function PromotionAccountResults({
  account,
  identifier,
  scores,
  linkedTvlCount,
}: {
  account: string;
  identifier: string;
  scores: number[];
  linkedTvlCount: number;
}) {
  const scoreTotal = scores.reduce((sum, score) => sum + score, 0);
  return (
    <section className="promotion-account" aria-label="Řádkové výsledky účtu na propagaci">
      <header>
        <div>
          <p className="eyebrow">KONTROLA ÚČASTNÍKA</p>
          <h2>Účet na propagaci</h2>
        </div>
        <code>{account}</code>
      </header>
      <p>
        Pod anonymním identifikátorem tu najdeš pouze statistický součet za
        každý použitý TVL. Názvy témat ani osobní údaje z okna D se sem nepřenášejí.
      </p>
      <div className="account-result-head" aria-hidden="true">
        <span>TVL</span><span>Propojení</span><span>Účet správce</span><span>Součet bodů</span>
      </div>
      {Array.from({ length: linkedTvlCount }, (_, index) => (
        <div className="account-result-row" key={index}>
          <code>{index === 0 ? identifier : `propojený TVL ${index + 1}`}</code>
          <b>{index === 0 ? "původní list" : "kopie jiného správce"}</b>
          <span>{account}</span>
          <strong>{index === 0 ? scoreTotal || "–" : "čeká na součet"}</strong>
        </div>
      ))}
      <small>
        Výsledek je načtený do všech propojených listů COTO: {linkedTvlCount}× TVL.
      </small>
    </section>
  );
}

function LiveScreenEditor({
  current,
  note,
  onNote,
  editableCopy,
  onEditableCopy,
  purposeText,
  onPurposeText,
  onRestorePurpose,
  voucherHelp,
  onVoucherHelp,
  layout,
  onLayout,
}: {
  current: number;
  note: string;
  onNote: (value: string) => void;
  editableCopy: EditableCopy;
  onEditableCopy: (key: keyof EditableCopy, value: string) => void;
  purposeText: string;
  onPurposeText: (value: string) => void;
  onRestorePurpose: () => void;
  voucherHelp: string;
  onVoucherHelp: (value: string) => void;
  layout: TvlLayout;
  onLayout: (key: keyof TvlLayout, value: number) => void;
}) {
  const editableFields: Partial<Record<number, Array<[keyof EditableCopy, string]>>> = {
    4: [
      ["roleSummary", "Žluté úvodní pole"],
      ["managerChoice", "Text v poli SPRÁVCE"],
      ["managerHelp", "Žlutá nápověda správce"],
      ["participantChoice", "Text v poli ÚČASTNÍK"],
      ["participantHelp", "Žlutá nápověda účastníka"],
      ["managerListLabel", "Nadpis seznamu správců"],
    ],
    5: [
      ["aresHeading", "Společný nadpis obrazovky"],
      ["aresInstructions", "Pokyny k ověření"],
    ],
    6: [
      ["verifiedManager", "Řádek ověřeného správce"],
      ["copySurveyLabel", "Pokyn pro kód jiného průzkumu"],
      ["variantPN", "Žlutá nápověda PN"],
      ["variantVL", "Žlutá nápověda VL"],
      ["variantPP", "Žlutá nápověda PP"],
      ["variantVT", "Žlutá nápověda VT"],
    ],
    7: [
      ["surveyChoiceLabel", "Nadpis první volby"],
      ["surveyChoiceHelp", "Nápověda první volby"],
      ["managerExperienceLabel", "Nadpis prostřední volby"],
      ["managerExperienceHelp", "Nápověda zkušeností 1–3"],
      ["surveyWeekLabel", "Nadpis volby týdne"],
      ["surveyWeekHelp", "Nápověda VL, VT a týdne"],
      ["screen7Guide", "Postup práce v obrazovce 07"],
      ["timestampPurpose", "Úloha časového razítka"],
      ["printedIdentityHelp", "Tištěné varianty VL a VT"],
    ],
    9: [["copyCountHelp", "Nápověda počtu kopií"]],
    10: [["copyCountHelp", "Nápověda počtu kopií"]],
  };
  const confirmWithEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.blur();
    }
  };

  return (
    <aside className="live-screen-editor" aria-label={`Opravy obrazovky ${current}`}>
      <header>
        <span>OPRAVY OBRAZOVKY</span>
        <strong>{String(current).padStart(2, "0")}</strong>
        <b>{screenSteps[current - 1]}</b>
      </header>
      <div className="editor-screen-list" aria-label="Číslování obrazovek">
        {screenSteps.map((_, index) => (
          <span className={index + 1 === current ? "active" : ""} key={index}>{String(index + 1).padStart(2, "0")}</span>
        ))}
      </div>
      {!editableFields[current] && (
        <label>
          Text přímo v levé obrazovce
          <textarea value={note} onKeyDown={confirmWithEnter} onChange={(event) => onNote(event.target.value)} />
        </label>
      )}
      {editableFields[current]?.map(([key, label]) => (
        <label key={key}>
          {label}
          <textarea
            value={editableCopy[key]}
            onKeyDown={confirmWithEnter}
            onChange={(event) => onEditableCopy(key, event.target.value)}
          />
        </label>
      ))}
      {current === 3 && (
        <>
          <label>
            Cíl a filosofie
            <textarea id="purpose-text-editor" className="long-editor" value={purposeText} onChange={(event) => onPurposeText(event.target.value)} />
          </label>
          <button type="button" onClick={onRestorePurpose}>VRÁTIT TEXT Z 29. 9. 2026</button>
        </>
      )}
      {current === 8 && (
        <>
          <label>
            Text pod dílem POUKÁZKA
            <textarea value={voucherHelp} onChange={(event) => onVoucherHelp(event.target.value)} />
          </label>
          <div className="layout-controls">
            <b>POSUN LINEK A OKEN NA A4</b>
            <label>Výška POUKÁZKY <output>{layout.voucher}%</output><input type="range" min="34" max="44" step="0.5" value={layout.voucher} onChange={(e) => onLayout("voucher", Number(e.target.value))} /></label>
            <label>Výška INVESTICE <output>{layout.investment}%</output><input type="range" min="23" max="32" step="0.5" value={layout.investment} onChange={(e) => onLayout("investment", Number(e.target.value))} /></label>
            <label>Výška řádku C <output>{layout.cRow}px</output><input type="range" min="18" max="31" value={layout.cRow} onChange={(e) => onLayout("cRow", Number(e.target.value))} /></label>
            <label>Výška okna D <output>{layout.windowD}%</output><input type="range" min="28" max="46" value={layout.windowD} onChange={(e) => onLayout("windowD", Number(e.target.value))} /></label>
            <label>Řádek identifikátoru D <output>{layout.identityRow}px</output><input type="range" min="13" max="25" value={layout.identityRow} onChange={(e) => onLayout("identityRow", Number(e.target.value))} /></label>
          </div>
        </>
      )}
      <p>Text se při psaní ihned mění na svém místě vlevo. Enter potvrdí; Shift+Enter vloží nový řádek.</p>
      <CommunicationPanel current={current} />
    </aside>
  );
}

function CommunicationPanel({ current }: { current: number }) {
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const request = `COTO / TVL — obrazovka ${String(current).padStart(2, "0")}\\n\\n${message.trim()}`;
  return (
    <section className="coto-communication" aria-label="Komunikace Honza a Karel">
      <h3>HONZA ↔ KAREL · POŽADAVKY A ZMĚNY</h3>
      <p>Popiš požadovanou změnu této obrazovky. Tlačítkem ji zkopíruješ a vložíš do našeho chatu ChatGPT. Toto okno zatím samo neposílá zprávy AI.</p>
      <label htmlFor="coto-message">Tvůj požadavek k obrazovce {String(current).padStart(2, "0")}</label>
      <textarea id="coto-message" rows={4} value={message} onChange={(event) => { setMessage(event.target.value); setCopied(false); }} placeholder="Co chceš změnit?" />
      <button type="button" disabled={!message.trim()} onClick={async () => {
        try {
          await navigator.clipboard.writeText(request);
          setCopied(true);
        } catch {
          const selection = document.getElementById("coto-message") as HTMLTextAreaElement | null;
          selection?.select();
          setCopied(false);
        }
      }}>{copied ? "ZKOPÍROVÁNO · VLOŽ DO CHATU" : "ZKOPÍROVAT PRO KARLA"}</button>
      <small>Bez automatického odesílání, bez ukládání osobních údajů na server.</small>
    </section>
  );
}

function ScreenBadge({ current }: { current: number }) {
  return (
    <div className="screen-badge" aria-label={"Obrazovka " + current}>
      <span>{String(current).padStart(2, "0")}</span>
      <b>{screenSteps[current - 1]}</b>
    </div>
  );
}

function CutLine({ label }: { label: string }) {
  return (
    <div className="cut">
      <span className="cut-scissors" aria-hidden="true">✂</span>
      <em>{label}</em>
      <i />
      <span className="cut-scissors cut-scissors-right" aria-hidden="true">✂</span>
    </div>
  );
}

function TvlSection({
  kind,
  cleanPreview = false,
  firstInsertedAt,
  sentCopies = 0,
  code,
  organiser,
  managerLogo,
  variant,
  surveyValue,
  title,
  validFrom,
  validTo,
  projects,
  participantScores,
  participantSymbols,
  personal,
  activationStamp,
  variationSourceCode,
  variationCopyStamp,
  currentDate,
  currentTime,
  timestampPurpose,
  printedIdentityHelp,
  voucherHelp,
  sheetNumber,
  showWindowGuides = false,
  codeVisible = true,
  showControls,
  headerFields,
  onBack,
  onFinish,
  onInspect,
}: {
  kind: SectionKind;
  cleanPreview?: boolean;
  firstInsertedAt?: string;
  sentCopies?: number;
  code: string;
  organiser: string;
  managerLogo?: string;
  variant: VariantCode;
  surveyValue: number;
  title: string;
  validFrom: string;
  validTo: string;
  projects: Project[];
  participantScores?: number[];
  participantSymbols?: string[];
  personal?: PersonalData;
  activationStamp?: string;
  variationSourceCode?: string;
  variationCopyStamp?: string;
  currentDate: string;
  currentTime: string;
  timestampPurpose: string;
  printedIdentityHelp: string;
  voucherHelp?: string;
  sheetNumber?: number;
  showWindowGuides?: boolean;
  codeVisible?: boolean;
  showControls?: boolean;
  headerFields?: { variant: ReactNode; value: ReactNode; week: ReactNode };
  onBack?: () => void;
  onFinish?: () => void;
  onInspect: (index: number) => void;
}) {
  const labels = {
    voucher: "POUKÁZKA",
    investment: "INVESTICE",
    receipt: "DOKLAD",
  };
  const numbers = { voucher: "1.", investment: "2.", receipt: "3." };
  const personalIdentifierLabel =
    variant === "PP" ? "Číslo bankovní transakce" : "RČ";
  const identifierCode = (codeVisible ? code : "").padEnd(17, " ").slice(0, 17);

  return (
    <section className={"tvl-section " + kind} aria-label={labels[kind]}>
      <div className="tvl-topline">
        {headerFields?.variant ?? <span>
          <b>{sheetNumber ? `Kód TVL č. ${String(sheetNumber).padStart(3, "0")}` : "Kód použité varianty COTO"}</b>
          <i>{codeVisible ? `${variant}001` : "—"}</i>
        </span>}
        <h2><em>{numbers[kind]}</em> {labels[kind]}</h2>
        {headerFields?.value ?? <span>
          <b>Datum prvního vložení</b>
          <i>{firstInsertedAt || "—"}</i>
        </span>}
        {headerFields?.week ?? <span className="validity">
          <b>Počet odeslaných kopií</b>
          <i>{sentCopies}</i>
        </span>}
      </div>

      <div className="tvl-columns">
        <div className="tvl-left">
          <div className="choice-box window-e">
            {showWindowGuides && <span className="window-letter">E</span>}
            <div>
              <span>Číslo volené strany</span>
              {["", ""].map((value, index) => <b key={index}>{value}</b>)}
            </div>
            <div>
              <span>Číslo vybraného kandidáta</span>
              {["", "", "", "", ""].map((value, index) => <b key={index}>{value}</b>)}
            </div>
          </div>

          <div className="identifier-label">
            <span>{showWindowGuides && <mark>B</mark>}Identifikační kód tiskopisu</span>
            <span>4 volitelné symboly</span>
          </div>
          <div className="identifier window-b">
            {identifierCode.split("").map((symbol, index) => (
              <span className="identifier-symbol identifier-generated" key={`generated-${index}`}>{symbol}</span>
            ))}
            {Array.from({ length: 4 }, (_, index) => (
              <span className="identifier-symbol" key={index}>
                {participantSymbols?.[index] || ""}
              </span>
            ))}
          </div>

          <div className="admin-box window-a">
            <div className="stamp">
              <span>{showWindowGuides && <mark>A</mark>}Ověřený správce z ARES</span>
              <i>{organiser.match(/\d{8}/)?.[0] || "IČO"}</i>
              <small>{organiser}</small>
              {managerLogo && <img className="manager-logo-in-window-a" src={managerLogo} alt="Logo ověřeného správce" />}
            </div>
            <div className="activation">
              <div className="running-date-time">
                <p><span>Datum</span><strong>{currentDate}</strong></p>
                <p><span>Běžící čas</span><strong>{currentTime}</strong></p>
              </div>
              <div className="timestamp-box">
                <strong className="timestamp-heading">ČASOVÉ RAZÍTKO</strong>
                <small>{timestampPurpose}</small>
                <b>{activationStamp || "zatím nevytvořeno"}</b>
              </div>
              {variationSourceCode && (
                <div className="variation-record">
                  <strong>VARIACE</strong>
                  <span>{variationSourceCode}</span>
                  <b>{variationCopyStamp || "časové razítko vznikne výběrem varianty"}</b>
                </div>
              )}
            </div>
            {kind === "investment" && showControls && (
              <div className="window-a-actions">
                <button onClick={onBack}>ZPĚT</button>
                <button onClick={onFinish}>UKONČIT</button>
              </div>
            )}
          </div>
        </div>

        <div className="tvl-right">
          <div className="survey-box">
            {codeVisible && !cleanPreview && <h3>{title}</h3>}
            <div className="project-list window-c">
              {showWindowGuides && <span className="window-letter">C</span>}
              <div className="project-columns">
                <span>{cleanPreview || !codeVisible ? "Problémy, návrhy řešení, nápady a projekty k hodnocení stupnicí 1–9" : "Návrh, otázka nebo projekt"}</span>
                <b>Hodnocení účastníkem 1–9</b>
              </div>
              {projects.map((project, index) => (
                <button
                  key={index}
                  className={"project-row " + (project.unused ? "unused-project" : "")}
                  onClick={() => onInspect(index)}
                  title={showControls
                    ? "Správce: kliknutím otevři nadpis a popis tématu"
                    : "Kliknutím otevři celý popis"}
                  aria-label="Otevřít téma v okně C"
                >
                  <span className="project-field">
                    <strong>
                      {project.unused ? "× NEPOUŽITO" : project.title || (cleanPreview ? "\u00a0" : "Klikni a zapiš projekt nebo otázku")}
                    </strong>
                  </span>
                  <span
                    className={
                      "participant-score " +
                      (participantScores?.[index] ? "returned" : "")
                    }
                  >
                    {project.unused ? "×" : participantScores?.[index] || ""}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {kind === "voucher" && (
            <div className="personal-only window-d">
              {showWindowGuides && <span className="window-letter">D</span>}
              <div className="personal-address">
                <div className="address-lines">
                  <span>Jméno a příjmení účastníka {personal?.name || "................................"}</span>
                  <span>ulice / část obce {personal?.street || "........................................"}</span>
                  <span>obec / PSČ {personal?.city || "..............................................."}</span>
                  <span>národnost {personal?.nationality || "............................................"}</span>
                </div>
                <div className="qr">
                  <span>Místo pro</span>
                  <b>osobní QR</b>
                </div>
              </div>
              <div className="personal-identifier-row">
                <b>{personalIdentifierLabel}</b>
                <span>{personal?.identity || (variant === "PP" ? "........................................" : "□ □ □ □ □ □ / □ □ □ □")}</span>
              </div>
            </div>
          )}

          {kind === "investment" && !cleanPreview && (
            <div className="section-explanation">
              <b>Kvalita účastníka je zdrojem i cílem správce.</b>
              <ol>
                <li>Správce vloží jeden až tři návrhy a číslicí 1–3 označí hodnotu svých zkušeností.</li>
                <li>Účastník každý projekt samostatně posílí hodnocením 1–9 bodů.</li>
                <li>Potvrzená akce přejde mezi živé a po týdnu do výsledků.</li>
              </ol>
              {(variant === "VL" || variant === "VT") && <p className="printed-identity-help">{printedIdentityHelp}</p>}
            </div>
          )}

          {kind === "receipt" && !cleanPreview && (
            <div className="section-explanation receipt-copy">
              <b>Výsledek se vrací na související TVL.</b>
              <p>
                Účastník podle identifikátoru dohledá svůj řádek, součet a další
                shodné projekty.
              </p>
            </div>
          )}
        </div>
      </div>

      {kind === "voucher" && !cleanPreview && (
        <div className="voucher-footer">
          <div className="voucher-instructions">
            {voucherHelp || defaultVoucherHelp}
          </div>
          <div className="invalid-warning">
            PŘI PŘEPISOVÁNÍ A ŠKRTÁNÍ JE TIŠTĚNÝ LIST NEPLATNÝ!
          </div>
        </div>
      )}
      {kind === "receipt" && !cleanPreview && (
        <div className="invalid-warning">
          PŘI PŘEPISOVÁNÍ A ŠKRTÁNÍ JE TIŠTĚNÝ LIST NEPLATNÝ!
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const weeks = useMemo(() => buildWeekOptions(), []);
  const [entryStage, setEntryStage] = useState<EntryStage>("icon");
  const [role, setRole] = useState<"manager" | "participant">("manager");
  const [sheetDraft, setSheetDraft] = useState<string[] | null>(null);
  const [variant, setVariant] = useState<VariantCode>("PN");
  const [hoveredVariant, setHoveredVariant] = useState<VariantCode>("PN");
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [organiser, setOrganiser] = useState("Jan Koňas · správce COTO · IČO 12226491");
  const [managerLogo, setManagerLogo] = useState("");
  const [ico, setIco] = useState("12226491");
  const [account, setAccount] = useState("4310751369/0800");
  const [aresVerified, setAresVerified] = useState(false);
  const [managerVerificationStatus, setManagerVerificationStatus] =
    useState<ManagerVerificationStatus>("idle");
  const [verifiedManagerName, setVerifiedManagerName] = useState("");
  const [verifiedManagerAddress, setVerifiedManagerAddress] = useState("");
  const [copySurveyMode, setCopySurveyMode] = useState(false);
  const [copiedSurveyCode, setCopiedSurveyCode] = useState("");
  const [start, setStart] = useState(weeks[0]?.start || "");
  const [surveyValue, setSurveyValue] = useState(1);
  const [screen7CodeChosen, setScreen7CodeChosen] = useState(false);
  const [experienceChosen, setExperienceChosen] = useState(false);
  const [weekChosen, setWeekChosen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [selectorOpen, setSelectorOpen] = useState<
    "variant" | "value" | "week" | null
  >(null);
  const [preview, setPreview] = useState(false);
  const [locked, setLocked] = useState(false);
  const [live, setLive] = useState<ConfirmedSurvey[]>([]);
  const [tourStep, setTourStep] = useState(0);
  const [roleHelp, setRoleHelp] = useState<"manager" | "participant" | null>(null);
  const [sampleReturn, setSampleReturn] = useState<EntryStage>("roles");
  const [directoryReturn, setDirectoryReturn] = useState<EntryStage>("roles");
  const [directoryManager, setDirectoryManager] = useState("");
  const [sourceReturn, setSourceReturn] = useState<EntryStage>("manager-rows");
  const [sourceTopic, setSourceTopic] = useState<number | null>(null);
  const [rootTopic, setRootTopic] = useState("");
  const [sourceManager, setSourceManager] = useState("");
  const [sourcePeriod, setSourcePeriod] = useState({ from: "", to: "", period: "" });
  const [resultRows, setResultRows] = useState<ResultRow[]>([]);
  const [draftSuffix, setDraftSuffix] = useState("COTO001");
  const [copySource, setCopySource] = useState<ConfirmedSurvey | null>(null);
  const [participantTvlCode, setParticipantTvlCode] = useState("");
  const [participantOpen, setParticipantOpen] = useState(false);
  const [scores, setScores] = useState<number[]>([0, 0, 0]);
  const [participantSymbols, setParticipantSymbols] = useState<string[]>(["", "", "", ""]);
  const [personal, setPersonal] = useState<PersonalData>(emptyPersonal);
  const [receipt, setReceipt] = useState("");
  const [showAccountResults, setShowAccountResults] = useState(false);
  const [copiedSurveyCount, setCopiedSurveyCount] = useState(0);
  const [wholeSurveyCopyCounts, setWholeSurveyCopyCounts] = useState<Record<string, number>>({});
  const [lastWholeSurveyCopyAt, setLastWholeSurveyCopyAt] = useState<Record<string, string>>({});
  const [variationSourceCode, setVariationSourceCode] = useState("");
  const [variationCopyStamp, setVariationCopyStamp] = useState("");
  const [copyPanelOpen, setCopyPanelOpen] = useState(false);
  const [copySelection, setCopySelection] = useState([true, true, true]);
  const [copyFeedback, setCopyFeedback] = useState("");
  const [shareFeedback, setShareFeedback] = useState("");
  const [activationStamp, setActivationStamp] = useState("");
  const [currentTime, setCurrentTime] = useState("");
  const [currentDate, setCurrentDate] = useState("");
  const [printCount, setPrintCount] = useState(1);
  const [formError, setFormError] = useState("");
  const [purposeText, setPurposeText] = useState(defaultPurposeText);
  const [screenCopy, setScreenCopy] = useState<Record<number, string>>(defaultScreenCopy);
  const [editableCopy, setEditableCopy] = useState<EditableCopy>(defaultEditableCopy);
  const [voucherHelp, setVoucherHelp] = useState(defaultVoucherHelp);
  const [tvlLayout, setTvlLayout] = useState<TvlLayout>(defaultTvlLayout);

  useEffect(() => {
    const showTime = () => {
      const now = new Date();
      setCurrentDate(now.toLocaleDateString("cs-CZ"));
      setCurrentTime(
        now.toLocaleTimeString("cs-CZ", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          fractionalSecondDigits: 3,
        }),
      );
    };
    showTime();
    const timer = window.setInterval(showTime, 83);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const restoreSavedWork = window.setTimeout(() => {
      setLive(readLocal<ConfirmedSurvey[]>(LOCAL_DIRECTORY, []));
      setResultRows(readLocal<ResultRow[]>(LOCAL_RESULTS, []));
      try {
        const savedCopy = window.localStorage.getItem(SCREEN_COPY_STORAGE_KEY);
        if (savedCopy) {
          const savedScreens = JSON.parse(savedCopy);
          if (savedScreens[1] === "Klikni na ikonu a otevři COTO.") delete savedScreens[1];
          setScreenCopy({ ...defaultScreenCopy, ...savedScreens });
        }
        const savedEditableCopy = window.localStorage.getItem(EDITABLE_COPY_STORAGE_KEY);
        if (savedEditableCopy) {
          const parsedCopy = JSON.parse(savedEditableCopy) as Partial<EditableCopy>;
          const migratedCopy = parsedCopy.aresInstructions === OLD_ARES_INSTRUCTIONS
            ? { ...parsedCopy, aresInstructions: defaultEditableCopy.aresInstructions }
            : parsedCopy;
          if (migratedCopy.aresHeading === "Ověření správce v ARES a účtu na propagaci v bankovním prostředí") delete migratedCopy.aresHeading;
          if (migratedCopy.roleSummary === "COTO je nástroj pro nejmenší správní a společenské celky – obce, spolky, školy nebo firmy, ale i pro osoby s vlastním IČO a samostatným účtem na propagaci. Na účtu správce ve výsledcích průzkumů najde každý účastník anonymně svůj vyplněný a odeslaný tiskopis TVL.") {
            delete migratedCopy.roleSummary;
          }
          setEditableCopy({ ...defaultEditableCopy, ...migratedCopy });
        }
        const savedLayout = window.localStorage.getItem(TVL_LAYOUT_STORAGE_KEY);
        if (savedLayout) {
          const parsed = JSON.parse(savedLayout);
          setTvlLayout(parsed.version === TVL_LAYOUT_VERSION
            ? { ...defaultTvlLayout, ...parsed.layout }
            : defaultTvlLayout);
          setVoucherHelp(parsed.voucherHelp || defaultVoucherHelp);
        }
      } catch {
        // Poškozené místní nastavení nesmí zastavit živou šablonu.
      }
    }, 0);
    return () => window.clearTimeout(restoreSavedWork);
  }, []);

  useEffect(() => {
    const savedPurpose = window.localStorage.getItem(PURPOSE_STORAGE_KEY);
    if (!savedPurpose || savedPurpose === previousPurposeText) return;
    const restoreSavedPurpose = window.setTimeout(() => setPurposeText(savedPurpose), 0);
    return () => window.clearTimeout(restoreSavedPurpose);
  }, []);

  const updatePurposeText = (nextText: string) => {
    setPurposeText(nextText);
    window.localStorage.setItem(PURPOSE_STORAGE_KEY, nextText);
  };

  const restorePurposeText = () => {
    setPurposeText(defaultPurposeText);
    window.localStorage.setItem(PURPOSE_STORAGE_KEY, defaultPurposeText);
  };

  const updateScreenCopy = (screen: number, value: string) => {
    setScreenCopy((current) => {
      const next = { ...current, [screen]: value };
      window.localStorage.setItem(SCREEN_COPY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updateEditableCopy = (key: keyof EditableCopy, value: string) => {
    setEditableCopy((current) => {
      const next = { ...current, [key]: value };
      window.localStorage.setItem(EDITABLE_COPY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updateVoucherHelp = (value: string) => {
    setVoucherHelp(value);
    window.localStorage.setItem(TVL_LAYOUT_STORAGE_KEY, JSON.stringify({ version: TVL_LAYOUT_VERSION, layout: tvlLayout, voucherHelp: value }));
  };

  const updateTvlLayout = (key: keyof TvlLayout, value: number) => {
    setTvlLayout((current) => {
      const next = { ...current, [key]: value };
      window.localStorage.setItem(TVL_LAYOUT_STORAGE_KEY, JSON.stringify({ version: TVL_LAYOUT_VERSION, layout: next, voucherHelp }));
      return next;
    });
  };

  const shareLiveApp = async () => {
    const url = window.location.origin + window.location.pathname;
    const shareData = {
      title: "COTO – živá aplikace",
      text: "Otevři COTO – živou aplikaci pro průzkum názorů.",
      url,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        setShareFeedback("Nabídka pro odeslání odkazu je otevřená.");
      } else {
        await navigator.clipboard.writeText(url);
        setShareFeedback("Odkaz na živou aplikaci je zkopírovaný.");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareFeedback("Odkaz zkopíruj z adresního řádku Chrome.");
    }
  };

  const receiptShare = Math.max(20, 96 - tvlLayout.voucher - tvlLayout.investment);

  const verifyManager = async () => {
    const normalizedIco = ico.replace(/\D/g, "");
    const normalizedAccount = account.replace(/\s/g, "");

    setAresVerified(false);
    setVerifiedManagerName("");
    setVerifiedManagerAddress("");

    if (!/^\d{8}$/.test(normalizedIco)) {
      setManagerVerificationStatus("error");
      setFormError("IČO musí mít přesně osm číslic.");
      return;
    }
    if (!hasValidIcoChecksum(normalizedIco)) {
      setManagerVerificationStatus("error");
      setFormError("IČO nemá platný kontrolní součet. Oprav číslice a zkus ověření znovu.");
      return;
    }
    if (!hasValidCzechAccount(normalizedAccount)) {
      setManagerVerificationStatus("error");
      setFormError("Účet na propagaci nemá platný český formát nebo kontrolní součet. Použij tvar předčíslí-číslo/čtyřmístný kód banky, případně číslo/čtyřmístný kód banky.");
      return;
    }

    setManagerVerificationStatus("checking");
    setFormError("");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch(`${ARES_SUBJECT_URL}/${normalizedIco}`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (response.status === 404) {
        setManagerVerificationStatus("error");
        setFormError(`IČO ${normalizedIco} nebylo v systému ARES nalezeno.`);
        return;
      }
      if (!response.ok) {
        throw new Error(`ARES odpověděl stavem ${response.status}`);
      }

      const subject = (await response.json()) as AresSubject;
      const returnedIco = String(subject.ico || "").padStart(8, "0");
      if (!subject.obchodniJmeno || returnedIco !== normalizedIco) {
        setManagerVerificationStatus("error");
        setFormError(`ARES nepotvrdil identitu pro IČO ${normalizedIco}.`);
        return;
      }

      setIco(normalizedIco);
      setAccount(normalizedAccount);
      setVerifiedManagerName(subject.obchodniJmeno);
      setVerifiedManagerAddress(subject.sidlo?.textovaAdresa || "Adresa v ARES není uvedena");
      setOrganiser(`${subject.obchodniJmeno} · IČO ${normalizedIco}`);
      setAresVerified(true);
      setManagerVerificationStatus("success");
      setFormError("");
    } catch (error) {
      setManagerVerificationStatus("error");
      setFormError(
        error instanceof DOMException && error.name === "AbortError"
          ? "ARES neodpověděl včas. Zkontroluj připojení a zkus ověření znovu."
          : "Spojení se systémem ARES se nezdařilo. Zkus ověření znovu; bez potvrzení se pracovní šablona neotevře.",
      );
    } finally {
      window.clearTimeout(timeout);
    }
  };
  const tvlLayoutStyle = {
    "--voucher-share": `${tvlLayout.voucher}%`,
    "--investment-share": `${tvlLayout.investment}%`,
    "--receipt-share": `${receiptShare}%`,
    "--c-row-height": `${tvlLayout.cRow}px`,
    "--window-d-height": `${tvlLayout.windowD}%`,
    "--window-d-id-height": `${tvlLayout.identityRow}px`,
  } as CSSProperties;

  const renderEditor = (current: number) => (
    <LiveScreenEditor
      current={current}
      note={screenCopy[current] || ""}
      onNote={(value) => updateScreenCopy(current, value)}
      editableCopy={editableCopy}
      onEditableCopy={updateEditableCopy}
      purposeText={purposeText}
      onPurposeText={updatePurposeText}
      onRestorePurpose={restorePurposeText}
      voucherHelp={voucherHelp}
      onVoucherHelp={updateVoucherHelp}
      layout={tvlLayout}
      onLayout={updateTvlLayout}
    />
  );

  const chosenVariant = variantOptions.find((option) => option.code === variant) || variantOptions[0];
  const title = variant + "1 · " + chosenVariant.name;

  const validity = useMemo(() => {
    const date = new Date(start + "T12:00:00");
    if (Number.isNaN(date.getTime())) return { from: "", to: "", period: "vyber týden" };
    const end = new Date(date);
    end.setDate(end.getDate() + 6);
    return {
      from: date.toLocaleDateString("cs-CZ"),
      to: end.toLocaleDateString("cs-CZ"),
      period: date.toLocaleDateString("cs-CZ") + " – " + end.toLocaleDateString("cs-CZ"),
    };
  }, [start]);

  const code = useMemo(() => {
    const datePart = start.replaceAll("-", "").padEnd(8, "0").slice(0, 8);
    return variant + datePart + draftSuffix;
  }, [start, variant, draftSuffix]);

  const updateProject = (index: number, patch: Partial<Project>) => {
    setProjects((items) =>
      items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
    setFormError("");
  };

  const chooseVariant = (nextVariant: VariantCode) => {
    if (copySurveyMode && copiedSurveyCode.trim() && !copiedSurveyCode.trim().toUpperCase().startsWith(nextVariant)) {
      setFormError("Variace musí zůstat ve stejné variantě jako původní průzkum.");
      return;
    }
    setVariant(nextVariant);
    setHoveredVariant(nextVariant);
    setScreen7CodeChosen(true);
    setExperienceChosen(false);
    setWeekChosen(false);
    setSelectorOpen(null);
    setFormError("");
  };

  const openWorkingVariant = (nextVariant: VariantCode) => {
    const sourceCode = copiedSurveyCode.trim().toUpperCase();
    if (copySurveyMode && !sourceCode) {
      setFormError("Vlož kód průzkumu, který chceš celý převzít.");
      return;
    }
    if (copySurveyMode && !sourceCode.startsWith(nextVariant)) {
      setFormError(`Kód ${sourceCode} patří do jiné varianty. Vyber stejnou variantu jako na začátku kódu.`);
      return;
    }
    if (copySurveyMode) {
      const source = live.find((survey) => survey.code.toUpperCase() === sourceCode && survey.variant === nextVariant);
      if (!source) {
        setFormError("Průzkum s tímto kódem není v aktuálním seznamu. Zkontroluj kód potvrzeného průzkumu.");
        return;
      }
      setCopySource(source);
      setSourceReturn("variants");
      setSourceTopic(null);
      setFormError("");
      setEntryStage("copy-source");
      return;
    }
    setVariationSourceCode("");
    setVariationCopyStamp("");
    setRootTopic("");
    setLocked(false);
    setPreview(false);
    setActivationStamp("");
    setProjects(initialProjects.map((project, index) => ({ ...project, title: sheetDraft?.[index] || "" })));
    setSheetDraft(null);
    setDraftSuffix(crypto.randomUUID().replaceAll("-", "").slice(0, 7).toUpperCase());
    setVariant(nextVariant);
    setHoveredVariant(nextVariant);
    setScreen7CodeChosen(copySurveyMode);
    setExperienceChosen(false);
    setWeekChosen(false);
    setSelectorOpen(null);
    setFormError("");
    setEntryStage("app");
  };

  const copyOneProject = (source: ConfirmedSurvey, index: number) => {
    const project = source.projects[index];
    if (!project || project.unused || !project.title.trim()) return;
    const now = new Date();
    const topic = topicKey(source, index);
    if (role === "participant") {
      const limits = readLocal<Record<string, number>>(LOCAL_COPY_LIMIT, {});
      if ((limits[topic] || 0) >= 2) { setFormError("Třetí pokus o zvětšení množiny tohoto projektu není povolen (omezení tohoto prohlížeče)."); return; }
      if (!writeLocal(LOCAL_COPY_LIMIT, { ...limits, [topic]: (limits[topic] || 0) + 1 })) { setFormError("Nelze uložit místní kontrolu opakování. Kopie nevznikla."); return; }
    }
    setRootTopic(topic);
    setSourceManager(source.managerName || "Správce průzkumu");
    setSourcePeriod({ from: source.validFrom, to: source.validTo, period: source.period });
    setDraftSuffix(crypto.randomUUID().replaceAll("-", "").slice(0, 7).toUpperCase());
    setProjects([{ ...project }, ...initialProjects.slice(1).map((row) => ({ ...row, unused: true }))]);
    setVariant(source.variant);
    setCopiedSurveyCode(source.code);
    setVariationSourceCode(source.code);
    setVariationCopyStamp(now.toLocaleString("cs-CZ", { fractionalSecondDigits: 3 }));
    setScores([0, 0, 0]);
    setParticipantSymbols(["", "", "", ""]);
    setPersonal(emptyPersonal);
    setReceipt("");
    setShowAccountResults(false);
    setSelected(null);
    setLocked(false);
    setPreview(false);
    setActivationStamp("");
    setScreen7CodeChosen(true);
    setExperienceChosen(false);
    setWeekChosen(role === "participant");
    setFormError("");
    if (role === "participant") {
      const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 7).toUpperCase();
      setParticipantTvlCode(source.code.slice(0, 10) + suffix);
      setParticipantOpen(true);
    }
    setCopySource(null);
    setEntryStage("app");
  };

  const startWholeSurveyCopy = (item: { code: string; variant: VariantCode }) => {
    setCopySurveyMode(true);
    setCopiedSurveyCode(item.code);
    setVariant(item.variant);
    setHoveredVariant(item.variant);
    setVariationSourceCode(item.code);
    setVariationCopyStamp(lastWholeSurveyCopyAt[item.code] || "");
    setLocked(false);
    setPreview(false);
    setActivationStamp("");
    setFormError("");
    setEntryStage("variants");
  };

  const chooseWeek = (nextStart: string) => {
    setStart(nextStart);
    setWeekChosen(true);
    setSelectorOpen(null);
    setFormError("");
  };

  const chooseSurveyValue = (nextValue: number) => {
    setSurveyValue(nextValue);
    setExperienceChosen(true);
    setWeekChosen(false);
    setSelectorOpen(null);
    setFormError("");
  };

  const openStampedPreview = () => {
    const activeProjects = projects.filter((project) => !project.unused);
    const missingProjects = projects
      .map((project, index) =>
        project.unused || (project.title.trim() && (variant === "PN" || project.detail.trim())) ? "" : String(index + 1),
      )
      .filter(Boolean);
    const minimumProjects = variant === "VL" ? 2 : 1;
    const projectError = activeProjects.length < minimumProjects
      ? variant === "VL"
        ? "Pro variantu Vyber lepší vyplň dvě nebo tři možnosti."
        : "Vyplň aspoň jeden návrh. Nepoužité řádky označ křížkem."
      : missingProjects.length
        ? `Doplň ${variant === "PN" ? "název" : "název i stručný popis"} v řádcích ${missingProjects.join(", ")}.`
        : "";
    const error = !screen7CodeChosen
      ? "Nejdřív vyber průzkum. Teprve potom se zobrazí jeho kód."
      : !experienceChosen
        ? "Vyber hodnotu zkušeností správce 1, 2 nebo 3."
        : !weekChosen
          ? "Vyber týden průzkumu od pondělí do neděle."
          : projectError;
    if (error) {
      setFormError(error);
      return;
    }
    if (!activationStamp) {
      const now = new Date();
      setActivationStamp(
        now.toLocaleString("cs-CZ", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          fractionalSecondDigits: 3,
        }),
      );
    }
    setLocked(true);
    setPreview(true);
    setFormError("");
  };

  const returnToEditing = () => {
    setPreview(false);
    setLocked(false);
    setActivationStamp("");
  };

  const confirm = () => {
    setPreview(false);
    setLocked(true);
    const current = readLocal<ConfirmedSurvey[]>(LOCAL_DIRECTORY, live);
    const order = Math.max(0, ...current.filter(item => item.managerId === ico && item.variant === variant).map(item => item.order || 0)) + 1;
    const updated = [...current.filter(item => item.code !== code), {
      title, period: validity.period, code, variant, projects, validFrom: validity.from, validTo: validity.to,
      activationStamp, managerId: ico, managerName: verifiedManagerName || organiser.split(" · IČO")[0],
      maskedAccount: maskValue(account), order, rootTopic: rootTopic || undefined,
    }];
    if (!writeLocal(LOCAL_DIRECTORY, updated)) { setFormError("Místní uložení průzkumu selhalo."); setPreview(true); return; }
    setLive(updated);
    if (copySurveyMode && copiedSurveyCode.trim()) {
      const sourceCode = copiedSurveyCode.trim().toUpperCase();
      setWholeSurveyCopyCounts((current) => ({
        ...current,
        [sourceCode]: (current[sourceCode] || 0) + 1,
      }));
      setLastWholeSurveyCopyAt((current) => ({
        ...current,
        [sourceCode]: variationCopyStamp || activationStamp,
      }));
    }
    setCopySurveyMode(false);
    setCopiedSurveyCode("");
    setRole("participant");
    setDirectoryReturn("roles");
    setEntryStage("manager-list");
  };

  const sendOpinion = () => {
    if (projects.some((project, index) => !project.unused && (scores[index] < 1 || scores[index] > 9))) {
      window.alert("Přiděl každému použitému návrhu hodnocení od 1 do 9 bodů.");
      return;
    }
    if (!rootTopic || !participantTvlCode || receipt) return;
    const stamp = new Date();
    const personalCode = participantCode + participantSymbols.join("");
    const current = readLocal<ResultRow[]>(LOCAL_RESULTS, resultRows);
    if (current.some(item => item.personalCode === personalCode)) { setFormError("Tento TVL už je uložen."); return; }
    const source = live.find(item => item.code === copiedSurveyCode);
    const topicScores: Record<string, number> = {};
    if (source) projects.forEach((project, index) => {
      if (project.unused) return;
      const matches = (item: Project | undefined) => !!item && !item.unused && item.title === project.title && item.detail === project.detail;
      const sourceIndex = matches(source.projects[index]) ? index : source.projects.findIndex(matches);
      if (sourceIndex >= 0) topicScores[source.code + ":" + sourceIndex] = scores[index];
    });
    const updated = [...current, { topic: rootTopic, personalCode, surveyCode: copiedSurveyCode || code, stamp: stamp.toISOString(), score: scores.reduce((sum, n) => sum + n, 0), ...(source ? { topicScores } : {}) }];
    if (!writeLocal(LOCAL_RESULTS, updated)) { setFormError("Místní uložení selhalo. Zkus to znovu."); return; }
    setResultRows(updated);
    setReceipt(
      participantCode + participantSymbols.join("") + "-" + stamp.getTime().toString(36).toUpperCase() + " · " +
      stamp.toLocaleString("cs-CZ", { fractionalSecondDigits: 3 }),
    );
    setShowAccountResults(true);
    setPersonal(emptyPersonal);
    setDirectoryReturn("roles");
    setEntryStage("manager-list");
    setParticipantOpen(false);
  };

  const copySelectedProjects = () => {
    const selectedProjects = projects.filter((project, index) => copySelection[index] && !project.unused);
    if (!selectedProjects.length) {
      setCopyFeedback("Vyber aspoň jeden nápad, otázku nebo projekt.");
      return;
    }
    const copiedText = selectedProjects
      .map((project) => project.title + "\n" + project.detail)
      .join("\n\n");
    void navigator.clipboard?.writeText(copiedText);
    setCopiedSurveyCount((count) => count + 1);
    setCopyFeedback(
      selectedProjects.length === 1
        ? "Zkopíroval se jeden vybraný námět a zůstal propojený s výsledkem."
        : `Zkopírovaly se ${selectedProjects.length} vybrané náměty a zůstaly propojené s výsledkem.`,
    );
  };

  const participantCode = role === "participant" && participantTvlCode ? participantTvlCode : code;
  const workingHeaderFields = {
    variant: (
      <div className="field-selector manager-help" data-help={editableCopy.surveyChoiceHelp}>
        <small aria-live="polite">Kód použité varianty COTO</small>
        <button
          disabled={locked || copySurveyMode}
          onClick={() => setSelectorOpen(selectorOpen === "variant" ? null : "variant")}
          aria-expanded={selectorOpen === "variant"}
        >
          <b>{screen7CodeChosen ? `${variant}001` : "\u00a0"}</b>
          <span>{screen7CodeChosen ? chosenVariant.name : "\u00a0"}</span>
          <em>▾</em>
        </button>
        {selectorOpen === "variant" && (
          <div className="selector-menu" role="listbox">
              <p className="header-field-help">{editableCopy.surveyChoiceHelp}</p>
            {variantOptions.map((option) => (
              <button
                key={option.code}
                className={screen7CodeChosen && variant === option.code ? "chosen" : ""}
                onClick={() => chooseVariant(option.code)}
              >
                <b>{option.code}001</b>
                <span>{option.name}<small>{option.description}</small></span>
              </button>
            ))}
          </div>
        )}
      </div>
    ),
    value: (
      <div className="field-selector manager-help value-selector" data-help={editableCopy.managerExperienceHelp}>
        <small aria-live="polite">{publicLabel(editableCopy.managerExperienceLabel)}</small>
        <button
          disabled={locked || !screen7CodeChosen}
          onClick={() => setSelectorOpen(selectorOpen === "value" ? null : "value")}
          aria-expanded={selectorOpen === "value"}
        >
          <b>{experienceChosen ? surveyValue : "\u00a0"}</b>
          <span>{experienceChosen
            ? surveyValue === 1 ? "20–39 let" : surveyValue === 2 ? "40–59 let" : "60–89 let"
            : "\u00a0"}</span>
          <em>▾</em>
        </button>
        {selectorOpen === "value" && (
          <div className="selector-menu value-menu" role="listbox">
              <p className="header-field-help">{editableCopy.managerExperienceHelp}</p>
            {[
              { value: 1, age: "20–39 let" },
              { value: 2, age: "40–59 let" },
              { value: 3, age: "60–89 let" },
            ].map((option) => (
              <button
                key={option.value}
                className={experienceChosen && surveyValue === option.value ? "chosen" : ""}
                onClick={() => chooseSurveyValue(option.value)}
              >
                <b>{option.value}</b><span>{option.age}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    ),
    week: (
      <div className="field-selector manager-help week-selector" data-help={editableCopy.surveyWeekHelp}>
        <small aria-live="polite">{publicLabel(editableCopy.surveyWeekLabel)}</small>
        <button
          disabled={locked || !screen7CodeChosen || !experienceChosen}
          onClick={() => setSelectorOpen(selectorOpen === "week" ? null : "week")}
          aria-expanded={selectorOpen === "week"}
        >
          <b>{weekChosen ? validity.period : "\u00a0"}</b><em>▾</em>
        </button>
        {selectorOpen === "week" && (
          <div className="selector-menu week-menu" role="listbox">
              <p className="header-field-help">{editableCopy.surveyWeekHelp}</p>
            {weeks.slice(0, 4).map((week) => (
              <button
                key={week.start}
                className={
                  (weekChosen && start === week.start ? "chosen" : "")
                }
                onClick={() => chooseWeek(week.start)}
              >
                {week.label}
              </button>
            ))}
          </div>
        )}
      </div>
    ),
  };


  const sharedTvl = {
    code: participantCode,
    firstInsertedAt: live.find(item => item.code === (role === "participant" ? copiedSurveyCode : code))?.activationStamp || "",
    sentCopies: resultRows.filter(row => row.surveyCode === (role === "participant" ? copiedSurveyCode : code)).length,
    organiser: role === "participant" && participantOpen ? sourceManager : organiser,
    managerLogo: role === "participant" ? "" : managerLogo,
    variant,
    surveyValue,
    title,
    validFrom: role === "participant" && participantOpen ? sourcePeriod.from : weekChosen ? validity.from : "",
    validTo: role === "participant" && participantOpen ? sourcePeriod.to : weekChosen ? validity.to : "",
    projects,
    participantSymbols,
    personal,
    activationStamp,
    variationSourceCode,
    variationCopyStamp,
    currentDate,
    currentTime,
    timestampPurpose: editableCopy.timestampPurpose,
    printedIdentityHelp: editableCopy.printedIdentityHelp,
    voucherHelp,
    codeVisible: screen7CodeChosen,
  };

  if (entryStage === "icon") {
    return (
      <main className="entry-screen with-live-editor coto-intro-screen">
        <ScreenBadge current={1} />
        {renderEditor(1)}
        <p className="screen-inline-copy coto-intro-copy" aria-live="polite">{screenCopy[1]}</p>
        <button
          className="coto-entry-icon video-look original-icon"
          onClick={() => setEntryStage("logo")}
          aria-label="Otevřít COTO"
        >
          <img src="/COTO-testovac/coto-icon-original-2026-09-28.png" alt="Původní ikona COTO" />
        </button>
      </main>
    );
  }

  if (entryStage === "logo") {
    return (
      <main className="entry-screen with-live-editor logo-entry-screen">
        <ScreenBadge current={2} />
        {renderEditor(2)}
        <section className="logo-entry-content" aria-label="Představení COTO">
        <p className="logo-entry-prompt">Klikni na logo a přečti si cíl a filosofii COTO.</p>
        <button
          className="coto-entry-logo coto-entry-logo-image"
          onClick={() => setEntryStage("purpose")}
          aria-label="Pokračovat z loga COTO k cíli aplikace"
        >
          <img
            src="/COTO-testovac/coto-logo-original.png"
            alt="COTO – Co/dáš a To/máš, aplikace pro spravedlivou výměnu informací"
          />
        </button>
        </section>
      </main>
    );
  }

  if (entryStage === "purpose") {
    return (
      <main className="entry-screen with-live-editor">
        <ScreenBadge current={3} />
        {renderEditor(3)}
        <section className="entry-panel purpose-panel" id="dokument-projekt-coto">
          <button
            className="purpose-close"
            onClick={() => setEntryStage("logo")}
            aria-label="Zpět k logu COTO"
          >
            ×
          </button>
          <div className="role-heading">
            <img className="entry-mini-logo" src="/COTO-testovac/coto-logo-original.png" alt="Logo COTO" />
            <div className="screen03-tvl-buttons" aria-label="Otevřít třídílný volební list">
              <button type="button" onClick={() => { setSampleReturn("purpose"); setEntryStage("tvl-original"); }}>originál TVL z roku 2012</button>
              <button type="button" onClick={() => { setSampleReturn("purpose"); setEntryStage("tvl-sample"); }}>digitální TVL pro řešení problémů</button>
            </div>
          </div>
          <div className="purpose-workspace">
            <div className="purpose-copy" aria-label="Výsledný text cíle a filosofie">
              {purposeText.split(/\n\s*\n/).map((paragraph, index) => (
                <p className={index === 2 ? "purpose-added" : undefined} key={index}>
                  {renderPurposeText(paragraph)}
                </p>
              ))}
            </div>
          </div>
          <div className="purpose-actions">
            <span>Dokument Projekt COTO</span>
            <button onClick={() => { setRoleHelp(null); setEntryStage("roles"); }}>POKRAČOVAT DO COTO →</button>
          </div>
        </section>
      </main>
    );
  }

  if (entryStage === "roles") {
    return (
      <main className="entry-screen with-live-editor">
        <ScreenBadge current={4} />
        {renderEditor(4)}
        <section className="entry-panel role-panel">
          <div className="role-heading">
            <img className="entry-mini-logo" src="/COTO-testovac/coto-logo-original.png" alt="Logo COTO" />
            <button type="button" className="role-tvl-button" onClick={() => { setSampleReturn("roles"); setEntryStage("tvl-sample"); }} aria-label="Otevřít celý digitální TVL na A4">
              TVL
            </button>
          </div>
          <div className="role-summary" aria-live="polite">
            {editableCopy.roleSummary.split(/\n\s*\n/).map((paragraph, index) => (
              <p key={index}>
                {paragraph.split(/(\bTVL\b)/).map((part, partIndex) => (
                  part === "TVL" ? <strong className="role-tvl-text" key={partIndex}>TVL</strong> : part
                ))}
              </p>
            ))}
          </div>
          <h1>Vyber si</h1>
          <div className="role-buttons">
            <button
              className="manager-help role-hover-help"
              data-show-help={roleHelp === "manager"}
              onPointerMove={(event) => { if (event.pointerType === "mouse") setRoleHelp("manager"); }}
              onPointerLeave={() => setRoleHelp(null)}
              data-help={editableCopy.managerHelp}
              onClick={() => { setRole("manager"); setEntryStage("ares"); }}
            >
              <strong>SPRÁVCE</strong>
              <small aria-live="polite">{editableCopy.managerChoice}</small>
            </button>
            <button
              className="manager-help role-hover-help"
              data-show-help={roleHelp === "participant"}
              onPointerMove={(event) => { if (event.pointerType === "mouse") setRoleHelp("participant"); }}
              onPointerLeave={() => setRoleHelp(null)}
              data-help={editableCopy.participantHelp}
              onClick={() => { setRole("participant"); setDirectoryReturn("roles"); setEntryStage("manager-list"); }}
            >
              <strong>ÚČASTNÍK</strong>
              <small aria-live="polite">{editableCopy.participantChoice}</small>
            </button>
          </div>
          <details className="mobile-role-help"><summary>Nápověda pro správce a účastníka</summary><p>{editableCopy.managerHelp}</p><p>{editableCopy.participantHelp}</p></details>
          <p>
            Jako správce vytváříš a potvrzuješ průzkum. Jako účastník si vybereš
            správce, otevřeš jeho živou aktivitu a posílíš témata svým TVL.
          </p>
          <section className="role-organiser-list" aria-label={editableCopy.managerListLabel}>
            <strong aria-live="polite">{editableCopy.managerListLabel}</strong>
            <button onClick={() => { setRole("participant"); setDirectoryReturn("roles"); setEntryStage("manager-list"); }}>
              <span>{organiser}</span>
              <small>{live.length ? `${live.length} živá aktivita` : "zatím bez živé aktivity"}</small>
              <em>→</em>
            </button>
          </section>
          <button onClick={() => { setTourStep(0); setEntryStage("tour"); }}>PROHLÍDKA COTO</button>
          <button className="muted" onClick={() => { setRoleHelp(null); setEntryStage("purpose"); }}>ZPĚT</button>
        </section>
      </main>
    );
  }

  if (entryStage === "tour") {
    const steps = [
      { title: "Správce nabídne řešení", text: "Ověření IČO v ARES: ••••1234; účet na propagaci: ••••/0800. Kontrola formátu účtu není potvrzení vlastníka." },
      { title: "Účastník vybere návrh", text: "Otevři správce, přečti si výsledkový řádek a celý TVL. Zvol jeden návrh a použij Kopírovat." },
      { title: "Přiděl hodnocení 1–9", text: "V náhledu celého TVL zkontroluj shodný kód a časový údaj. Ulož nebo vytiskni svůj TVL." },
      { title: "Zkontroluj svůj výsledek", text: "POUKÁZKA zůstává u tebe, anonymní kód a hodnocení propojí ostatní díly s výsledkovým řádkem. V této ukázce se údaje ukládají jen v prohlížeči." },
    ];
    return <main className="entry-screen coto-directory"><section className="entry-panel directory-panel">
      <h1>Prohlídka COTO</h1><p>Ukázka · záměrně skryté údaje · krok {tourStep + 1} ze {steps.length}</p>
      <article className="tour-step" key={tourStep}><h2>{steps[tourStep].title}</h2><p>{steps[tourStep].text}</p></article>
      <button disabled={tourStep === 0} onClick={() => setTourStep(step => step - 1)}>PŘEDCHOZÍ</button>
      {tourStep < steps.length - 1 ? <button onClick={() => setTourStep(step => step + 1)}>DALŠÍ</button> : <button onClick={() => setEntryStage("roles")}>DOKONČIT</button>}
      <button className="muted" onClick={() => setEntryStage("roles")}>ZAVŘÍT PROHLÍDKU</button>
    </section></main>;
  }

  if (entryStage === "tvl-original") {
    return (
      <main className="readonly-screen tvl-sheets-screen">
        <div className="readonly-toolbar">
          <strong>originál TVL z roku 2012</strong>
          <button onClick={() => setEntryStage(sampleReturn)}>ZPĚT</button>
          <button onClick={() => setEntryStage("tvl-sample")}>digitální TVL pro řešení problémů</button>
          <a href="/COTO-testovac/tvl-original-2012.pdf" target="_blank" rel="noreferrer">Otevřít originál PDF</a>
        </div>
        <OriginalTvlSheet />
      </main>
    );
  }

  if (entryStage === "tvl-sample") {
    return (
      <main className="readonly-screen tvl-sheets-screen">
        <div className="readonly-toolbar">
          <strong>digitální TVL pro řešení problémů</strong>
          <button onClick={() => setEntryStage(sampleReturn)}>ZPĚT</button>
          <button onClick={() => setEntryStage("tvl-original")}>originál TVL z roku 2012</button>

        </div>
        <DigitalTvlSheet
          surveys={live} results={resultRows}
          onOpenSurvey={(surveyCode, draft) => {
            const survey = live.find(item => item.code === surveyCode);
            if (!survey) return;
            const first = survey.projects.findIndex(project => !project.unused);
            if (first < 0) return;
            setRole("participant"); setProjects(survey.projects.map(project => ({ ...project })));
            setScores(draft.scores); setParticipantSymbols(draft.symbols); setPersonal(draft.personal);
            setVariant(survey.variant); setCopiedSurveyCode(survey.code);
            setSourceManager(survey.managerName || "Správce průzkumu");
            setSourcePeriod({ from: survey.validFrom, to: survey.validTo, period: survey.period });
            setRootTopic(topicKey(survey, first)); setParticipantTvlCode(draft.code);
            setVariationSourceCode(survey.code);
            setVariationCopyStamp(new Date().toLocaleString("cs-CZ", { fractionalSecondDigits: 3 }));
            setParticipantOpen(true); setScreen7CodeChosen(true); setWeekChosen(true);
            setReceipt(""); setLocked(false); setPreview(false); setActivationStamp("");
            setFormError(""); setEntryStage("app");
          }}
          onManager={(titles) => {
            setSheetDraft(titles); setRole("manager"); setCopySurveyMode(false);
            setCopiedSurveyCode(""); setDirectoryReturn("roles"); setFormError(""); setEntryStage("ares");
          }}
          onParticipant={() => {
            setRole("participant"); setDirectoryReturn("roles"); setFormError(""); setEntryStage("manager-list");
          }}
        />
      </main>
    );
  }

  if (entryStage === "ares") {
    return (
      <main className="entry-screen with-live-editor">
        <ScreenBadge current={5} />
        {renderEditor(5)}
        <section className="entry-panel manager-entry">
          <img className="entry-mini-logo" src="/COTO-testovac/coto-logo-original.png" alt="Logo COTO" />
          <h1 aria-live="polite">{editableCopy.aresHeading}</h1>
          <p className="ares-instructions" aria-live="polite">{editableCopy.aresInstructions}</p>
          <label
            className="manager-help help-right"
            data-help="Osm číslic IČO určí správce a později se přenese do okna A všech tří dílů."
          >
            IČO správce
            <input
              inputMode="numeric"
              value={ico}
              onChange={(event) => {
                setIco(event.target.value.replace(/\D/g, "").slice(0, 8));
                setAresVerified(false);
                setManagerVerificationStatus("idle");
                setFormError("");
              }}
            />
          </label>
          <label
            className="manager-help help-right"
            data-help="Číslo účtu se zkontroluje podle českého formátu a bankovního kontrolního součtu. Majitele účtu potvrdí bankovní prostředí při připojení účtu."
          >
            Účet na propagaci
            <input
              value={account}
              onChange={(event) => {
                setAccount(event.target.value);
                setAresVerified(false);
                setManagerVerificationStatus("idle");
                setFormError("");
              }}
            />
          </label>
          {!aresVerified ? (
            <button
              className="manager-help help-right"
              data-help="Zkontroluje IČO přímo v ARES a číslo účtu podle českých bankovních pravidel."
              onClick={verifyManager}
              disabled={managerVerificationStatus === "checking"}
            >
              {managerVerificationStatus === "checking"
                ? "OVĚŘUJI IČO V ARES…"
                : "OVĚŘIT IDENTITU SPRÁVCE"}
            </button>
          ) : (
            <>
              <div className="ares-ok" role="status" aria-live="polite">
                <strong>Ověřeno v ARES: {verifiedManagerName}</strong>
                <span>IČO {ico}</span>
                <span>{verifiedManagerAddress}</span>
                <span>Účet {account}: platný český formát a kontrolní součet.</span>
                <small>Majitele účtu potvrdí bankovní prostředí při připojení účtu.</small>
              </div>
              <label className="manager-logo-upload">
                Logo firmy nebo obce pod identitu v okně A
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setManagerLogo(String(reader.result || ""));
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <button
                className="manager-help help-right"
                data-help="Otevře čtyři způsoby použití COTO. Zvolený kód se přenese do záhlaví TVL."
                onClick={() => { setCopySurveyMode(false); setCopiedSurveyCode(""); setVariationSourceCode(""); setVariationCopyStamp(""); setEntryStage("variants"); }}
              >
                OTEVŘI NOVÝ PRŮZKUM A VYBER VARIANTU
              </button>
              <button
                className="manager-help help-right"
                data-help="Otevře seznam správců a jejich návrhů. Zvolený návrh převezmeš do svého TVL."
                onClick={() => { setRole("participant"); setDirectoryReturn("ares"); setEntryStage("manager-list"); }}
              >
                Otevři seznam správců a vlož kód jiného průzkumu
              </button>
            </>
          )}
          {managerVerificationStatus === "checking" && (
            <p className="ares-checking" role="status" aria-live="polite">
              Ověřuji IČO {ico} ve veřejném systému ARES…
            </p>
          )}
          {formError && <p className="form-error">{formError}</p>}
          <button className="muted" onClick={() => setEntryStage("roles")}>ZPĚT</button>
        </section>
      </main>
    );
  }

  if (entryStage === "variants") {
    return (
      <main className="entry-screen with-live-editor">
        <ScreenBadge current={6} />
        {renderEditor(6)}
        <section className="entry-panel variant-panel">
          <img className="entry-mini-logo" src="/COTO-testovac/coto-logo-original.png" alt="Logo COTO" />
          <p className="verified-manager" aria-live="polite">{editableCopy.verifiedManager}: <b>{organiser}</b></p>
          {copySurveyMode && (
            <div className="variation-source-choice">
              <label className="copy-survey-code">
                <span aria-live="polite">{editableCopy.copySurveyLabel}</span>
                <input value={copiedSurveyCode} onChange={(event) => setCopiedSurveyCode(event.target.value.toUpperCase())} placeholder="např. PN20260930COTO001" />
              </label>
              <p>
                <b>Variace:</b> {copiedSurveyCode || "vlož kód"}
                <span>Poslední kopie: {lastWholeSurveyCopyAt[copiedSurveyCode.trim().toUpperCase()] || "zatím žádná"}</span>
              </p>
            </div>
          )}
          <details className="variant-instructions">
            <summary>Kopírování návrhu a uložení TVL</summary>
            <p>V seznamu správců otevři celý TVL ke čtení, nebo v režimu kopírování vlož kód průzkumu a zvol stejnou variantu. Klikni na jeden návrh. Do nového TVL se přenese jeho název, popis a kód původního průzkumu. Hodnocení vyplníš znovu.</p>
            <p>Pro vlastní záznam si můžeš místo tisku pořídit snímek obrazovky telefonu a uložit ho do Fotek nebo na USB disk. Pro účetnictví si uschovej také potvrzení o platbě.</p>
          </details>
          {variantOptions.map((option) => (
            <div key={option.code}>
              <button
                className={"variant-choice " + (hoveredVariant === option.code ? "active" : "")}
                onMouseEnter={() => setHoveredVariant(option.code)}
                onFocus={() => setHoveredVariant(option.code)}
                onClick={() => openWorkingVariant(option.code)}
              >
                <b>{option.code}</b>
                <span>{option.name}<small>{option.description}</small></span>
                <em aria-label="Potvrdit výběr">➜</em>
              </button>
              <details className="variant-instructions">
                <summary>Nápověda k variantě {option.code}</summary>
                <p>{editableCopy[variantHelpKeys[option.code]]}</p>
              </details>
            </div>
          ))}
          {formError && <p className="form-error">{formError}</p>}
          <button className="muted" onClick={() => setEntryStage("ares")}>ZPĚT</button>
        </section>
      </main>
    );
  }

  if (entryStage === "dashboard") {
    return (
      <main className="dashboard-screen with-live-editor">
        <ScreenBadge current={9} />
        {renderEditor(9)}
        <header className="dashboard-logo">
          <div className="dashboard-title">
            <small>OBRAZOVKA 09 · PŘEHLED SPRÁVCE</small>
            <button className="dashboard-home" onClick={() => setEntryStage("icon")}>COTO</button>
          </div>
          <div>
            <strong>{organiser}</strong>
            <small>Ověřená identita správce · ARES</small>
          </div>
        </header>
        <p className="screen-inline-copy dashboard-inline-copy" aria-live="polite">{screenCopy[9]}</p>
        <button
          className="new-survey manager-help"
          data-help="Založí nový průzkum a vrátí správce k výběru varianty."
          onClick={() => { setLocked(false); setActivationStamp(""); setCopySurveyMode(false); setCopiedSurveyCode(""); setVariationSourceCode(""); setVariationCopyStamp(""); setEntryStage("variants"); }}
        >
          + NOVÝ PRŮZKUM
        </button>
        <section className="manager-columns">
          <div>
            <p className="eyebrow">ŽIVÉ</p>
            <h2>Živé průzkumy</h2>
            {live.map((item) => (
              <article key={item.code}>
                <span className="live-dot" />
                <div>
                  <b>{item.title}</b>
                  <span className="survey-list-status">
                    <small>Živý týden: {item.period}</small>
                    <button
                      className="survey-copy-count manager-help help-right"
                      data-help={editableCopy.copyCountHelp}
                      onClick={() => startWholeSurveyCopy(item)}
                    >
                      Kopírováno {wholeSurveyCopyCounts[item.code] || 0}×
                    </button>
                  </span>
                  <small>Pořadí použité varianty: {item.variant}1</small>
                  <button onClick={() => setEntryStage("readonly")}>OTEVŘÍT JEN KE ČTENÍ A KOPÍROVÁNÍ</button>
                  <button onClick={() => { setRole("participant"); setCopySource(item); setSourceReturn("dashboard"); setSourceTopic(null); setEntryStage("copy-source"); }}>
                    OTEVŘÍT JAKO ÚČASTNÍK
                  </button>
                  <button
                    onClick={() => { setCopyPanelOpen(true); setCopyFeedback(""); setEntryStage("readonly"); }}
                    title="Vybereš jeden, dva nebo všechny tři náměty a zachováš jejich spojení s výsledky"
                  >
                    VYBRAT 1–3 TÉMATA PRO DALŠÍHO SPRÁVCE
                  </button>
                  {copiedSurveyCount > 0 && (
                    <small>
                      Propojeno s dalšími správci: {copiedSurveyCount}. Výsledky se načtou
                      na všech {copiedSurveyCount + 1} použitých TVL.
                    </small>
                  )}
                </div>
                <code>{item.code}</code>
              </article>
            ))}
          </div>
          <div>
            <p className="eyebrow">UKONČENÉ A VÝSLEDKY</p>
            <h2>Ukončené průzkumy</h2>
            <p className="empty-column">
              Po skončení týdne se aktivita přesune sem. Shodná témata se
              seskupí a součtový výsledek se vrátí do souvisejících TVL.
            </p>
            {live.map((item) => (
              <article className="scheduled-result" key={`ended-${item.code}`}>
                <span className="live-dot" />
                <div>
                  <b>{item.variant}1 · po skončení týdne</b>
                  <small>{item.code}</small>
                  <small>Časové razítko zachová spojení s výsledky účtu na propagaci.</small>
                </div>
              </article>
            ))}
          </div>
        </section>
        {receipt && (
          <PromotionAccountResults
            account={account}
            identifier={receipt.split(" · ")[0]}
            scores={scores}
            linkedTvlCount={copiedSurveyCount + 1}
          />
        )}
        <ResultsJourney
          scoreTotal={receipt ? scores.reduce((sum, score) => sum + score, 0) : undefined}
          linkedTvlCount={copiedSurveyCount + 1}
        />
      </main>
    );
  }

  if (entryStage === "manager-list" || entryStage === "manager-rows") {
    const managers = Array.from(new Map(live.map(survey => [survey.managerId || survey.managerName || "local", survey])).entries());
    const selectedSurveys = live.filter(survey => (survey.managerId || survey.managerName || "local") === directoryManager);
    return (
      <main className="entry-screen coto-directory">
        <section className="entry-panel directory-panel">
          <img className="entry-mini-logo" src="/COTO-testovac/coto-logo-original.png" alt="Logo COTO" />
          <h1>{entryStage === "manager-list" ? "Seznam správců" : "Výsledkové řádky správce"}</h1>
          <p className="prototype-warning">Testovací průchod: záznamy jsou pouze v tomto prohlížeči, nikoli ve společné databázi.</p>
          {receipt && <p role="status">TVL zkušebně uložen. Kontrolní kód: {receipt}</p>}
          {entryStage === "manager-list" ? <>
            <form className="directory-search" onSubmit={(event) => { event.preventDefault(); const match = live.find(item => item.code === copiedSurveyCode.trim().toUpperCase()); if (!match) { setFormError("Kód nebyl v místním seznamu nalezen."); return; } setDirectoryManager(match.managerId || match.managerName || "local"); setCopySource(match); setSourceTopic(null); setSourceReturn("manager-rows"); setFormError(""); setEntryStage("copy-source"); }}><label>Kód jiného průzkumu<input value={copiedSurveyCode} onChange={(event) => { setCopiedSurveyCode(event.target.value); setFormError(""); }} /></label><button type="submit">OTEVŘÍT TVL</button></form>{formError && <p role="alert" className="form-error">{formError}</p>}
            {managers.length === 0 && <p>Zatím zde není potvrzený návrh. Správce ho nejprve vytvoří a uzamkne.</p>}
            {managers.map(([id, survey]) => <button className="directory-manager" key={id} onClick={() => { setDirectoryManager(id); setEntryStage("manager-rows"); }}>
              <b>{survey.managerName || "Správce průzkumu"}</b>
              <small>IČO {maskValue(survey.managerId || "")} · Účet {survey.maskedAccount || "••••"}</small>
              <span>{live.filter(item => (item.managerId || item.managerName || "local") === id).length} TVL →</span>
            </button>)}
            <button className="muted" onClick={() => { if (directoryReturn === "ares") setRole("manager"); setFormError(""); setEntryStage(directoryReturn); }}>ZPĚT</button>
            {directoryReturn === "roles" && <button onClick={() => { setRole("manager"); setEntryStage("ares"); }}>ZALOŽIT NOVÝ PRŮZKUM</button>}
          </> : <>
            <h2>{selectedSurveys[0]?.managerName || "Správce průzkumu"}</h2>
            {selectedSurveys.flatMap(survey => survey.projects.map((project, index) => {
              if (project.unused) return null;
              const records = resultRows.flatMap(row => {
                const score = row.topicScores?.[survey.code + ":" + index];
                if (score !== undefined) return [{ ...row, score, legacy: false }];
                if (!row.topicScores && row.topic === topicKey(survey, index)) return [{ ...row, legacy: true }];
                return [];
              });
              const last = records[records.length - 1];
              return <article className="directory-result" key={survey.code + ":" + index}>
                <button onClick={() => { setCopySource(survey); setSourceTopic(index); setSourceReturn("manager-rows"); setFormError(""); setEntryStage("copy-source"); }}>
                  <span>{survey.activationStamp} · {survey.variant}{survey.order || 1} · {survey.code}</span>
                  <span>Poslední vložení: {last ? new Date(last.stamp).toLocaleString("cs-CZ") : survey.activationStamp} · Hodnocení {records.filter(row => !row.legacy).length}× · Součet {records.filter(row => !row.legacy).reduce((sum, row) => sum + row.score, 0)}</span>
                  <strong>{project.title}</strong>
                </button>
                {records.map(row => <div className="directory-personal-result" key={row.personalCode}><code>{row.personalCode}</code><span>{new Date(row.stamp).toLocaleString("cs-CZ")} · {row.legacy ? `starší součet TVL ${row.score}` : `${row.score} bodů`}</span></div>)}
              </article>;
            }))}
            <button className="muted" onClick={() => setEntryStage("manager-list")}>ZPĚT NA SEZNAM SPRÁVCŮ</button>
          </>}
        </section>
      </main>
    );
  }

  if (entryStage === "participant-preview") {
    const participantPreview = { ...sharedTvl, participantScores: scores, codeVisible: true };
    return (
      <main className="readonly-screen participant-final">
        <div className="readonly-toolbar"><strong>TVŮJ CELÝ TVL · {activationStamp}</strong>
          <button onClick={() => { setActivationStamp(""); setLocked(false); setEntryStage("app"); }}>ZPĚT K OPRAVÁM</button>
          <button onClick={() => window.print()}>ULOŽIT JAKO PDF / VYTISKNOUT</button>
          <button onClick={sendOpinion}>ODESÍLÁM (ZKUŠEBNĚ)</button>
        </div>
        <p className="prototype-warning">POUKÁZKA zůstává u tebe. Zkušebně se uloží pouze anonymní výsledkový řádek, bez okna D. Tiskový dialog umožní uložit PDF.</p>
        {formError && <p role="alert" className="form-error">{formError}</p>}
        <div className="preview-scroll"><div className="tvl-paper original-a4" style={tvlLayoutStyle}>
          <TvlSection kind="voucher" {...participantPreview} onInspect={() => {}} />
          <CutLine label="oddělit POUKÁZKU" />
          <TvlSection kind="investment" {...participantPreview} onInspect={() => {}} />
          <CutLine label="oddělit INVESTICI" />
          <TvlSection kind="receipt" {...participantPreview} onInspect={() => {}} />
        </div></div>
        <div className="print-batch" aria-hidden="true"><div className="tvl-paper printed-sheet original-a4" style={tvlLayoutStyle}>
          <TvlSection kind="voucher" {...participantPreview} onInspect={() => {}} />
          <CutLine label="oddělit POUKÁZKU" />
          <TvlSection kind="investment" {...participantPreview} onInspect={() => {}} />
          <CutLine label="oddělit INVESTICI" />
          <TvlSection kind="receipt" {...participantPreview} onInspect={() => {}} />
        </div></div>
      </main>
    );
  }

  if (entryStage === "copy-source" && copySource) {
    const sourceTvl = {
      ...sharedTvl,
      ...copySource,
      code: copySource.code,
      organiser: copySource.managerName || "Správce průzkumu",
      managerLogo: "",
      personal: undefined,
      participantSymbols: ["", "", "", ""],
      variationSourceCode: undefined,
      variationCopyStamp: undefined,
      codeVisible: true,
    };
    const copyProject = (index: number) => { setSourceTopic(index); setFormError(""); };
    return (
      <main className="readonly-screen">
        <ScreenBadge current={8} />
        <div className="readonly-toolbar">
          <strong>CELÝ TVL KE ČTENÍ</strong>
          <button onClick={() => { setCopySource(null); setEntryStage(sourceReturn); }}>ZAVŘÍT</button>
        </div>
        <section className="copy-topics-panel">
          <h2>Převzít jeden návrh do nového TVL</h2>
          <p>Vyber jeden návrh přímo v listu nebo po přečtení jeho popisu níže.</p>
        </section>
        <div className="tvl-paper original-a4" style={tvlLayoutStyle}>
          <TvlSection kind="voucher" {...sourceTvl} onInspect={copyProject} />
          <CutLine label="oddělit POUKÁZKU" />
          <TvlSection kind="investment" {...sourceTvl} onInspect={copyProject} />
          <CutLine label="oddělit INVESTICI" />
          <TvlSection kind="receipt" {...sourceTvl} onInspect={copyProject} />
        </div>
        <section className="copy-topics-panel">
          {copySource.projects.map((project, index) => project.unused ? null : (
            <article key={index}>
              <h3>{project.title}</h3>
              <p>{project.detail}</p>
              <button onClick={() => copyProject(index)}>{sourceTopic === index ? "Vybráno" : "VYBRAT NÁVRH"}</button>
            </article>
          ))}
        </section>
        <section className="copy-topics-panel"><p>{sourceTopic !== null ? copySource.projects[sourceTopic]?.title : "Vyber návrh"}</p>{formError && <p role="alert" className="form-error">{formError}</p>}<button onClick={() => { setCopySource(null); setEntryStage(sourceReturn); }}>ZAVŘÍT</button><button disabled={sourceTopic === null} onClick={() => { if (sourceTopic !== null) copyOneProject(copySource, sourceTopic); }}>KOPÍROVAT</button></section>
      </main>
    );
  }

  if (entryStage === "readonly") {
    return (
      <main className="readonly-screen with-live-editor">
        <ScreenBadge current={8} />
        {renderEditor(8)}
        <div className="readonly-toolbar">
          <strong>OBRAZOVKA 08 · CELÝ TVL</strong>
          <p className="screen-inline-copy" aria-live="polite">{screenCopy[8]}</p>
          <button onClick={() => setEntryStage("dashboard")}>ZPĚT NA PŘEHLED</button>
          <button onClick={() => { setCopyPanelOpen((open) => !open); setCopyFeedback(""); }}>
            VYBRAT TÉMATA KE KOPÍROVÁNÍ
          </button>
          {role === "manager" && (
            <label className="print-count-control">
              Počet číslovaných TVL
              <input
                type="number"
                min="1"
                max="999"
                value={printCount}
                onChange={(event) => setPrintCount(Math.max(1, Math.min(999, Number(event.target.value) || 1)))}
              />
            </label>
          )}
          <button onClick={() => window.print()}>TISKNOUT CELÝ TVL NA JEDNU A4</button>
          {role === "manager" ? (
            <button
              className="survey-copy-count manager-help help-right"
              data-help={editableCopy.copyCountHelp}
              onClick={() => startWholeSurveyCopy({ code, variant })}
            >
              Kopírováno {wholeSurveyCopyCounts[code] || 0}×
            </button>
          ) : (
            <strong className="survey-copy-count manager-help" data-help={editableCopy.copyCountHelp}>
              Kopírováno {wholeSurveyCopyCounts[code] || 0}×
            </strong>
          )}
        </div>
        {copyPanelOpen && (
          <section className="copy-topics-panel" aria-label="Výběr témat pro dalšího správce">
            <div>
              <p className="eyebrow">KOPÍROVÁNÍ TÉMAT</p>
              <h2>Vyber jeden nebo více vhodných námětů</h2>
              <p>Další správce převezme jen označené názvy a popisy. Jejich výsledky zůstanou propojené s použitými TVL.</p>
            </div>
            <div className="copy-topic-choices">
              {projects.map((project, index) => (
                <label key={project.title + index}>
                  <input
                    type="checkbox"
                    disabled={project.unused}
                    checked={copySelection[index]}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setCopySelection((current) => current.map((value, itemIndex) => itemIndex === index ? checked : value));
                      setCopyFeedback("");
                    }}
                  />
                  <span>{project.unused ? "× Nepoužitý řádek" : project.title || "Nevyplněný námět"}</span>
                </label>
              ))}
            </div>
            <button type="button" onClick={copySelectedProjects}>ZKOPÍROVAT VYBRANÉ PRO DALŠÍHO SPRÁVCE</button>
            {copyFeedback && <strong className="copy-feedback" role="status">{copyFeedback}</strong>}
          </section>
        )}
        <div className="tvl-paper original-a4" style={tvlLayoutStyle}>
          <TvlSection kind="voucher" {...sharedTvl} sheetNumber={role === "manager" ? 1 : undefined} participantScores={receipt ? scores : undefined} onInspect={setSelected} />
          <CutLine label="oddělit POUKÁZKU" />
          <TvlSection kind="investment" {...sharedTvl} sheetNumber={role === "manager" ? 1 : undefined} participantScores={receipt ? scores : undefined} onInspect={setSelected} />
          <CutLine label="oddělit INVESTICI" />
          <TvlSection kind="receipt" {...sharedTvl} sheetNumber={role === "manager" ? 1 : undefined} participantScores={receipt ? scores : undefined} onInspect={setSelected} />
        </div>
        {receipt && (
          <PromotionAccountResults
            account={account}
            identifier={receipt.split(" · ")[0]}
            scores={scores}
            linkedTvlCount={copiedSurveyCount + 1}
          />
        )}
        <ResultsJourney
          scoreTotal={receipt ? scores.reduce((sum, score) => sum + score, 0) : undefined}
          linkedTvlCount={copiedSurveyCount + 1}
        />
        <div className="print-batch" aria-hidden="true">
          {(role === "manager"
            ? Array.from({ length: Math.min(999, printCount) }, (_, index) => index)
            : [0]
          ).map((copyIndex) => {
            const printCode = role === "participant" ? participantCode : code.slice(0, 14) + String(copyIndex + 1).padStart(3, "0");
            const readonlyPrintShared = {
              ...sharedTvl,
              code: printCode,
              sheetNumber: role === "manager" ? copyIndex + 1 : undefined,
            };
            return (
              <div className="tvl-paper printed-sheet original-a4" style={tvlLayoutStyle} key={printCode}>
                <TvlSection kind="voucher" {...readonlyPrintShared} participantScores={receipt ? scores : undefined} onInspect={() => {}} />
                <CutLine label="oddělit POUKÁZKU" />
                <TvlSection kind="investment" {...readonlyPrintShared} participantScores={receipt ? scores : undefined} onInspect={() => {}} />
                <CutLine label="oddělit INVESTICI" />
                <TvlSection kind="receipt" {...readonlyPrintShared} participantScores={receipt ? scores : undefined} onInspect={() => {}} />
              </div>
            );
          })}
        </div>
      </main>
    );
  }

  return (
    <main className="application-screen with-live-editor">
      <ScreenBadge current={role === "participant" ? 10 : 7} />
      {renderEditor(role === "participant" ? 10 : 7)}
      <nav className="topbar">
        <div>
          <button className="topbar-home" onClick={() => setEntryStage("icon")} aria-label="Zobrazit titulní stránku COTO">
            <b>COTO</b>
          </button>
          <span>{chosenVariant.name + " · " + variant}</span>
        </div>
        <div className="role-switch" aria-label="Volba role">
          <button className={role === "manager" ? "active" : ""} onClick={() => { if (role !== "manager") { setRole("manager"); setEntryStage("ares"); } }}>Správce</button>
          <button className={role === "participant" ? "active" : ""} onClick={() => { if (role !== "participant") { setRole("participant"); setDirectoryReturn("roles"); setEntryStage("manager-list"); } }}>Účastník</button>
        </div>
        <div className="topbar-actions">
          <button className="share-live-link" onClick={shareLiveApp}>🌐 COTO – ŽIVÁ APLIKACE</button>
          <div className="status">
            <i className={locked ? "locked" : "draft"} />
            {locked ? "Uzamčeno · živý projekt" : "Živá pracovní šablona"}
          </div>
        </div>
      </nav>
      {shareFeedback && <p className="share-feedback" role="status">{shareFeedback}</p>}

      {role === "participant" ? (
        <>
          <header className="intro participant-intro">
            <div>
              <p className="eyebrow">OBRAZOVKA 10 · ÚČASTNÍK · VYPLŇOVACÍ PRŮCHOD</p>
              <h1>Vyber si správce.<br />Otevři jeho aktivitu.</h1>
            </div>
            <p aria-live="polite">{screenCopy[10]}</p>
          </header>

          <section className="participant-shell">
            <div className="organiser-column">
              <p className="eyebrow">SEZNAM SPRÁVCŮ</p>
              <div className="organiser-choice active">
                <span>01</span>
                <div>
                  <b>{organiser}</b>
                  <small>Živých průzkumů: {live.length}</small>
                </div>
              </div>
              {live.map((survey) => (
                <p key={survey.code}>
                  <button onClick={() => { setCopySource(survey); setSourceReturn("app"); setSourceTopic(null); setEntryStage("copy-source"); }}>
                    Otevřít TVL ke čtení · {survey.title} · {survey.code}
                  </button>
                </p>
              ))}
            </div>

            <div className="activity-column">
              {!participantOpen ? (
                <div className="empty-state">
                  <b>{live.length ? "Vyber průzkum správce" : "Správce zatím nemá potvrzenou živou aktivitu"}</b>
                  <span>{live.length ? "Potom se zobrazí jeho živý TVL." : "Nejdřív v roli správce vyplň a potvrď pracovní šablonu."}</span>
                </div>
              ) : (
                <>
                  <div className="activity-head">
                    <div>
                      <span className="variant">{variant}</span>
                      <div><small>ŽIVÁ AKTIVITA</small><h2>{title}</h2></div>
                    </div>
                    <code>{participantCode}</code>
                  </div>
                  {participantTvlCode && <p>Původní průzkum: {variationSourceCode}</p>}
                  <div className="participant-period-row">
                    <p className="participant-period">Živý týden: {sourcePeriod.period || validity.period}</p>
                    <strong className="survey-copy-count manager-help" data-help={editableCopy.copyCountHelp}>
                      Kopírováno {wholeSurveyCopyCounts[code] || 0}×
                    </strong>
                  </div>

                  <fieldset className="personal-form">
                    <legend>Osobní údaje · pouze na POUKÁZCE</legend>
                    <label>
                      Jméno a příjmení
                      <input value={personal.name} onChange={(event) => setPersonal({ ...personal, name: event.target.value })} />
                    </label>
                    <label>
                      Ulice / část obce
                      <input value={personal.street} onChange={(event) => setPersonal({ ...personal, street: event.target.value })} />
                    </label>
                    <label>
                      Obec a PSČ
                      <input value={personal.city} onChange={(event) => setPersonal({ ...personal, city: event.target.value })} />
                    </label>
                    <label>
                      Národnost
                      <input value={personal.nationality} onChange={(event) => setPersonal({ ...personal, nationality: event.target.value })} />
                    </label>
                    <label>
                      {variant === "PP" ? "Číslo bankovní transakce" : "RČ"}
                      <input value={personal.identity} onChange={(event) => setPersonal({ ...personal, identity: event.target.value })} />
                    </label>
                  </fieldset>

                  <fieldset className="participant-symbol-form">
                    <legend>Čtyři volitelné symboly účastníka</legend>
                    <p>Každé políčko přijme jeden tvůj symbol. Můžeš je nechat prázdná.</p>
                    <div>
                      {participantSymbols.map((symbol, index) => (
                        <input
                          key={index}
                          aria-label={`Volitelný symbol ${index + 1}`}
                          maxLength={1}
                          value={symbol}
                          onChange={(event) => {
                            const nextSymbol = event.target.value.replace(/\s/g, "").slice(-1).toUpperCase();
                            setParticipantSymbols((current) =>
                              current.map((item, itemIndex) => itemIndex === index ? nextSymbol : item),
                            );
                          }}
                        />
                      ))}
                    </div>
                  </fieldset>

                  <div className="participant-projects">
                    {projects.map((project, index) => project.unused ? null : (
                      <article key={index}>
                        <button className="participant-detail" onClick={() => setSelected(index)}>
                          <span aria-hidden="true">•</span>
                          <div>
                            <b>{project.title || "Nevyplněné téma"}</b>
                            <small>Kliknutím otevři celý popis návrhu</small>
                          </div>
                        </button>
                        <label>
                          Tvoje hodnocení
                          <select
                            value={scores[index]}
                            onChange={(event) =>
                              setScores((current) =>
                                current.map((score, scoreIndex) =>
                                  scoreIndex === index ? Number(event.target.value) : score,
                                ),
                              )
                            }
                          >
                            <option value="0">zvol 1–9</option>
                            {Array.from({ length: 9 }, (_, score) => (
                              <option key={score + 1} value={score + 1}>{score + 1} bodů</option>
                            ))}
                          </select>
                        </label>
                      </article>
                    ))}
                  </div>

                  {formError && <p role="alert" className="form-error">{formError}</p>}
                  <button className="muted" onClick={() => setEntryStage("manager-list")}>ZPĚT NA SEZNAM SPRÁVCŮ</button>
                  {!receipt ? (
                    <button className="send-opinion" onClick={() => {
                      if (projects.some((project, index) => !project.unused && (scores[index] < 1 || scores[index] > 9))) { setFormError("Přiděl návrhu hodnocení od 1 do 9."); return; }
                      setFormError(""); setActivationStamp(new Date().toLocaleString("cs-CZ", { fractionalSecondDigits: 3 })); setLocked(true); setEntryStage("participant-preview");
                    }}>NÁHLED CELÉHO TVL A ČASOVÉ RAZÍTKO</button>
                  ) : (
                    <div className="participant-receipt">
                      <p className="eyebrow">OSOBNÍ KONTROLNÍ KÓD</p>
                      <strong>{receipt}</strong>
                      <p>
                        Tento kód spojuje tvůj DOKLAD s pozdějším součtovým
                        výsledkem, aniž by se do něj přeneslo okno D.
                      </p>
                      <button onClick={() => window.print()}>TISK / ULOŽIT CELÝ TVL NA JEDNU A4</button>
                      <small className="mobile-print-help">V telefonu můžeš zvolit „Uložit jako PDF“ a přiložit soubor ke zprávě SMS nebo MMS. Pro vlastní potřebu si můžeš uložit snímek obrazovky do Fotek.</small>
                      <button onClick={() => setEntryStage("readonly")}>ZOBRAZIT VÝSLEDEK VRÁCENÝ DO TVL</button>
                      <button onClick={() => setShowAccountResults((shown) => !shown)}>
                        {showAccountResults ? "SKRÝT ŘÁDKY ÚČTU NA PROPAGACI" : "ZKONTROLOVAT ŘÁDKY ÚČTU NA PROPAGACI"}
                      </button>
                    </div>
                  )}
                  {receipt && showAccountResults && (
                    <PromotionAccountResults
                      account={account}
                      identifier={receipt.split(" · ")[0]}
                      scores={scores}
                      linkedTvlCount={copiedSurveyCount + 1}
                    />
                  )}
                  <ResultsJourney
                    scoreTotal={receipt ? scores.reduce((sum, score) => sum + score, 0) : undefined}
                    linkedTvlCount={copiedSurveyCount + 1}
                  />
                  <p className="prototype-warning">
                    Tato verze neodesílá skutečný hlas ani peníze. Slouží k
                    ověření celého vyplňovacího postupu.
                  </p>
                </>
              )}
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="live-workbench">
            <img className="screen7-logo" src="/COTO-testovac/coto-logo-original.png" alt="Logo aplikace COTO" />
            {variationSourceCode && (
              <p className="working-variation manager-help" data-help={editableCopy.copyCountHelp}>
                <b>Variace</b>
                <span>{variationSourceCode}</span>
                <strong>{variationCopyStamp}</strong>
              </p>
            )}

            <p className="screen7-guide" aria-live="polite">{editableCopy.screen7Guide}</p>
            <div className="screen7-period-controls">{workingHeaderFields.value}{workingHeaderFields.week}</div>

            <div className="working-paper-wrap">
              <div
                className="tvl-paper working-investment"
              >
                <TvlSection
                  kind="investment"
                  {...sharedTvl}
                  showControls
                  headerFields={{ variant: workingHeaderFields.variant, value: <span><b>Datum prvního vložení</b><i>{sharedTvl.firstInsertedAt || "—"}</i></span>, week: <span><b>Počet odeslaných kopií</b><i>{sharedTvl.sentCopies}</i></span> }}
                  onBack={() => setEntryStage("variants")}
                  onFinish={openStampedPreview}
                  onInspect={setSelected}
                />
              </div>
            </div>

            <section className="timestamp-help" aria-live="polite">
              <strong>ČASOVÉ RAZÍTKO</strong>
              <p>{editableCopy.timestampPurpose}</p>
            </section>
            {(variant === "VL" || variant === "VT") && (
              <p className="printed-identity-screen-help" aria-live="polite">{editableCopy.printedIdentityHelp}</p>
            )}
            {formError && <p className="form-error work-error">{formError}</p>}
            <div className="workbench-actions">
              <button
                className="manager-help"
                data-help="Vrátí tě k výběru varianty bez potvrzení a uzamčení TVL."
                onClick={() => setEntryStage("variants")}
              >
                ZPĚT
              </button>
              <button
                className="print-working-tvl manager-help"
                data-help="Vytiskne právě vyplněný třídílný TVL na jednu A4. V telefonu můžeš výstup uložit jako PDF."
                onClick={() => window.print()}
              >
                TISKNOUT CELÝ TVL NA JEDNU A4
              </button>
              <button
                className="finish-work manager-help"
                data-help="Vytvoří a zobrazí časové razítko, zamkne editaci a otevře celý TVL před potvrzením."
                onClick={openStampedPreview}
              >
                UKONČIT · VYTVOŘIT ČASOVÉ RAZÍTKO
              </button>
            </div>
          </section>

        </>
      )}

      {selected !== null && (
        <div className="modal-backdrop" onMouseDown={() => setSelected(null)}>
          <section className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <button className="close" onClick={() => setSelected(null)}>×</button>
            <p className="eyebrow">TÉMA PRŮZKUMU</p>
            <h2>Projekt, námět nebo otázka</h2>
            <label className="unused-project-toggle">
              <input
                type="checkbox"
                disabled={role === "participant" || locked}
                checked={projects[selected].unused}
                onChange={(event) => updateProject(selected, { unused: event.target.checked })}
              />
              <span>Nepoužitý řádek označit křížkem ×</span>
            </label>
            <label
              className="manager-help help-right"
              data-help="Vlož krátký název tématu. Po uložení se objeví ve všech třech dílech TVL."
            >
              Nadpis
              <input
                autoFocus
                disabled={role === "participant" || locked || projects[selected].unused}
                value={projects[selected].title}
                onChange={(event) => updateProject(selected, { title: event.target.value })}
              />
            </label>
            <label
              className="manager-help help-right"
              data-help="Sem lze vložit zkopírovaný text. Účastník otevře úplný popis kliknutím na název tématu."
            >
              Stručný popis
              <textarea
                disabled={role === "participant" || locked || projects[selected].unused}
                rows={6}
                value={projects[selected].detail}
                onChange={(event) => updateProject(selected, { detail: event.target.value })}
              />
            </label>
            <div className="modal-note">
              Správce označí hodnotu svých zkušeností číslicí 1–3 v horní
              nabídce. Účastník hodnotí každý použitý návrh 1–9 body. Uložený
              řádek se ihned přenese do všech tří dílů TVL.
            </div>
            <button
              className="save manager-help help-right"
              data-help="Uloží změnu a okamžitě ji přenese do POUKÁZKY, INVESTICE i DOKLADU."
              onClick={() => setSelected(null)}
            >
              {role === "participant" || locked ? "ZAVŘÍT" : "ULOŽIT A PŘENÉST DO TVL"}
            </button>
          </section>
        </div>
      )}

      {preview && (
        <div className="preview-overlay">
          <div className="preview-toolbar">
            <div>
              <b>OBRAZOVKA 08 · CELÝ TVL · časové razítko {activationStamp}</b>
              <span>
                Zkontroluj POUKÁZKU, INVESTICI a DOKLAD. Časové razítko už
                uzamklo editaci; celý TVL můžeš vytisknout pro evidenci správce.
              </span>
            </div>
            <div>
              <label className="print-count-control">
                Počet číslovaných TVL
                <input
                  type="number"
                  min="1"
                  max="999"
                  value={printCount}
                  onChange={(event) => setPrintCount(Math.max(1, Math.min(999, Number(event.target.value) || 1)))}
                />
              </label>
              <button
                className="manager-help"
                data-help="Zruší právě vytvořené časové razítko a vrátí správce do živé šablony."
                onClick={returnToEditing}
              >
                ZPĚT K OPRAVÁM
              </button>
              <button
                className="manager-help"
                data-help="Vytiskne celý třídílný TVL na jednu A4 pro evidenci správce."
                onClick={() => window.print()}
              >
                TISKNOUT CELÝ TVL PRO EVIDENCI
              </button>
              <button
                className="confirm manager-help"
                data-help="Přesune průzkum s kódem a pořadím varianty do seznamu živých; po skončení týdne přejde do ukončených."
                onClick={confirm}
              >
                POTVRDIT {variant}1
              </button>
            </div>
          </div>
          <div className="preview-scroll">
            <div className="tvl-paper original-a4" style={tvlLayoutStyle}>
              <TvlSection kind="voucher" {...sharedTvl} sheetNumber={1} onInspect={setSelected} />
              <CutLine label="oddělit POUKÁZKU" />
              <TvlSection kind="investment" {...sharedTvl} sheetNumber={1} onInspect={setSelected} />
              <CutLine label="oddělit INVESTICI" />
              <TvlSection kind="receipt" {...sharedTvl} sheetNumber={1} onInspect={setSelected} />
            </div>
          </div>
        </div>
      )}

      <div className="print-batch" aria-hidden="true">
        {(role === "manager"
          ? Array.from({ length: Math.min(999, printCount) }, (_, index) => index)
          : receipt ? [0] : []
        ).map((copyIndex) => {
          const printCode = role === "participant" ? participantCode : code.slice(0, 14) + String(copyIndex + 1).padStart(3, "0");
          const printShared = {
            ...sharedTvl,
            code: printCode,
            sheetNumber: role === "manager" ? copyIndex + 1 : undefined,
            participantScores: role === "participant" ? scores : undefined,
            participantSymbols: role === "participant" ? participantSymbols : ["", "", "", ""],
          };
          return (
            <div className="tvl-paper printed-sheet original-a4" style={tvlLayoutStyle} key={printCode}>
              <TvlSection kind="voucher" {...printShared} onInspect={() => {}} />
              <CutLine label="oddělit POUKÁZKU" />
              <TvlSection kind="investment" {...printShared} onInspect={() => {}} />
              <CutLine label="oddělit INVESTICI" />
              <TvlSection kind="receipt" {...printShared} onInspect={() => {}} />
            </div>
          );
        })}
      </div>
    </main>
  );
}

