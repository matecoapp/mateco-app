// Texty protokolu o odovzdaní a prevzatí stroja — jedno miesto pre platformu (App.jsx) aj portál (CustomerPortal.jsx).
// SK texty sú doslovne z papierového vzoru (zhodné s pôvodnými v App.jsx) a nemenia sa — tlač musí vyzerať
// identicky pre daňovú kontrolu. EN je preklad (rozhodnutie 12. 11.: „rental“, nájomca = lessee); platí slovenská verzia.

// 14-bodový kontrolný zoznam — checklist v dátach je pole indexov bez vlastných popisiek, poradie sa nesmie meniť.
export const HANDOVER_CHECKLIST_ITEMS = [
  "Technický stav zariadenia",
  "Čistota stroja",
  "Zaškolenie obsluhy",
  "Nabitie akumulátorov",
  "Ovládací pult a ovládanie zariadenia",
  "Núdzové ovládanie zariadenia",
  "Stav náplní (olej, elektrolyt, nafta)",
  "Nabíjačka a pripojovací kábel",
  "Podložky pod podperné nohy",
  "Kľúče",
  "Revízie a denník zdvíhacieho zariadenia",
  "Návod na obsluhu",
  "Svetelný panel, rezervné koleso a predné koleso",
  "AdBlue – regenerácia motora", // preklep papierového vzoru opravený (Rado 24. 11., 34b)
];
export const HANDOVER_CHECKLIST_ITEMS_EN = [
  "Technical condition of the machine",
  "Cleanliness of the machine",
  "Operator briefing",
  "Battery charge",
  "Control panel and machine controls",
  "Emergency controls",
  "Fluid levels (oil, electrolyte, diesel)",
  "Charger and connecting cable",
  "Outrigger pads",
  "Keys",
  "Inspection records and lifting equipment logbook",
  "Operating manual",
  "Light bar, spare wheel and front wheel",
  "AdBlue – engine regeneration",
];
// Bod 7 od 1.1.22 (Rado 8. 12.: naftu píšu šoféri/checkeri zvlášť): nový text len pre protokoly s checklistV >= 2 — staré sa tlačia s pôvodným.
export const FLUIDS_V2 = "Stav náplní (hydraulický olej, elektrolyt)";
export const FLUIDS_V2_EN = "Fluid levels (hydraulic oil, electrolyte)";
export const checklistItems = (p, en) => {
  const base = en ? HANDOVER_CHECKLIST_ITEMS_EN : HANDOVER_CHECKLIST_ITEMS;
  return (Number(p?.checklistV) || 0) >= 2 ? base.map((x, i) => (i === 6 ? (en ? FLUIDS_V2_EN : FLUIDS_V2) : x)) : base;
};
// Právny text z papierového vzoru — doslovne, nemení sa. Zobrazuje sa vo formulári aj v tlači.
export const HANDOVER_LEGAL_RULES = [
  "V zmysle vyhlášky MPSVaR SR č. 508/2009, obsluhovať vyhradené zariadenie môžu len oprávnené osoby s príslušným osvedčením.",
  "Podpisom tohto protokolu prechádza zodpovednosť na nájomcu",
  "Pravidelne dobíjať akumulátory pracovnej plošiny",
  "Pravidelne kontrolovať a dopĺňať stav elektrolytu",
  "Pieskovanie z pracovnej plošiny je prísne zakázané",
  "Náklady na vyčistenie pracovnej plošiny znáša nájomca!",
];
export const HANDOVER_LEGAL_RULES_EN = [
  "Under Decree No. 508/2009 of the Ministry of Labour, Social Affairs and Family of the Slovak Republic, designated equipment may only be operated by authorised persons holding the relevant certificate.",
  "By signing this protocol, responsibility passes to the lessee",
  "Charge the platform’s batteries regularly",
  "Check and top up the electrolyte level regularly",
  "Sandblasting from the platform is strictly prohibited",
  "The cost of cleaning the platform will be borne by the lessee!",
];
export const HANDOVER_VOP_NOTE = 'Neoddeliteľnou súčasťou protokolu sú "VŠEOBECNÉ OBCHODNÉ PODMIENKY" (VOP) zverejnené na www.matecoslovakia.sk';
export const HANDOVER_VOP_NOTE_EN = 'The "GENERAL TERMS AND CONDITIONS" published at https://www.matecoslovakia.sk/en/general-terms-and-conditions/ form an integral part of this protocol.';
export const HANDOVER_TRANSLATION_NOTE_EN = "This is a translation of the Slovak protocol. In case of any discrepancy, the Slovak version prevails.";
export const PRIVACY_URL = "https://www.matecoslovakia.sk/zasady-ochrany-osobnych-udajov/";
export const PRIVACY_URL_EN = "https://www.matecoslovakia.sk/en/privacy/";

// Popisy 9 záberov (podľa slovenského popisu — server ho posiela po slovensky).
export const SHOT_LABEL_EN = {
  "Ľavá strana": "Left side", "Pravá strana": "Right side", "Predná strana": "Front", "Zadná strana": "Rear",
  "Kôš / kabína s ovládaním": "Platform / cab with controls", "Motohodiny": "Hour meter", "Nosná časť (nožnice / ramená)": "Lifting structure (scissors / booms)",
  "Valce a piesty": "Cylinders and pistons", "Zdvihnutý stav": "Raised position", "Fotka poškodenia": "Damage photo",
  "Celok": "Overall view", "Detail / štítok": "Detail / rating plate", // príslušenstvo (1.1.24)
};

// Hlavička, polia a pätka protokolu: slovenský text → anglický.
export const PROTOKOL_EN = {
  "Protokol": "Protocol",
  "PROTOKOL O ODOVZDANÍ A PREVZATÍ STROJA": "MACHINE HANDOVER AND ACCEPTANCE PROTOCOL",
  "Protokol č.": "Protocol no.",
  "Sériové číslo": "Serial number",
  "Typ / Názov": "Type / Model",
  "Nájomca": "Lessee",
  "Nájomná zmluva č.": "Rental agreement no.",
  "Fakturačná adresa": "Billing address",
  "ŠPZ vozidla": "Vehicle registration",
  "Miesto prenájmu": "Place of rental",
  "Objednaná doba prenájmu": "Booked rental period",
  "PREVZATIE": "HANDOVER",
  "VRÁTENIE": "RETURN",
  "Za nájomcu": "For the lessee",
  "Za prenajímateľa": "For the lessor",
  "Zákazník nebol prítomný — bez podpisu": "Customer not present — no signature",
  "— zatiaľ bez podpisu —": "— not signed yet —",
  "Zákazka bola prevzatá zákazníkom pred zavedením tohto systému — prevzatie nie je zdokumentované.": "The customer took over the machine before this system was introduced — the handover is not documented.",
  "Stroj je v prenájme — zatiaľ nebol vrátený.": "The machine is rented out — not returned yet.",
  "Zásady prenájmu pracovnej plošiny": "Terms of rental of the access platform",
  "Zásady ochrany osobných údajov": "Privacy policy",
  "IČO 36620114 · DIČ 2020083076 · IČ DPH SK2020083076": "Company ID (IČO) 36620114 · Tax ID (DIČ) 2020083076 · VAT ID SK2020083076",
  "Spoločnosť je zapísaná v Obchodnom registri Okresného súdu Banská Bystrica, vložka číslo 8576/S, oddiel s.r.o.": "The company is registered in the Commercial Register of the District Court of Banská Bystrica, Section: Sro, Insert No. 8576/S.",
  "ČSOB banka": "ČSOB",
};
// protokolT(en)("Nájomca") → „Lessee“ v angličtine, inak slovenský text bez zmeny.
export const protokolT = (en) => (sk) => (en && PROTOKOL_EN[sk]) || sk;

export const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// „2026-11-12“ → „12 Nov 2026“ (ako portál).
export function fmtDateEn(iso) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-");
  return y && MONTHS_EN[Number(m) - 1] && d ? `${Number(d)} ${MONTHS_EN[Number(m) - 1]} ${y}` : iso || "—";
}

// Papierový protokol (k65): namiesto prázdneho checklistu a „bez podpisu“ jedna veta — mená z papiera (odovzdal / prevzal),
// bez „prenajímateľa“ pri mene (odovzdávať mohol externý prepravca).
export function paperProtocolLine(ret, date, by, to, en) {
  const [y, m, d] = String(date || "").slice(0, 10).split("-");
  const day = en ? fmtDateEn(date) : y && m && d ? `${Number(d)}. ${Number(m)}. ${y}` : "—";
  return en
    ? `${ret ? "Return" : "Handover"} according to the paper protocol of ${day} — handed over by ${by || "—"}, received by ${to || "—"}; the original is held by the lessor.`
    : `${ret ? "Vrátenie" : "Odovzdanie"} podľa papierového protokolu z ${day} — odovzdal ${by || "—"}, prevzal ${to || "—"}; originál je u prenajímateľa.`;
}

// Pri vrátení je bod 2 „Čistota stroja“ vždy „Potrebné umytie“ (fakturuje sa) — tlač a portál ho ukážu neutrálne
// „Umytie: áno / nie“, nie ako červený ✗ (zákazník to bral ako výčitku; 1.1.22). Dáta ani poplatok sa nemenia.
export const RETURN_WASH_NOTE_SK = "Potrebné umytie";
// 1.1.33 (Rado 18. 12., bod 9): bod 1 „Technický stav“ pri zvoze predvolene „Kontrola na depe“ (returnStatus "depo") — tiež neutrálne.
export const RETURN_DEPOT_SK = "Kontrola na depe";
export const RETURN_DEPOT_EN = "Inspection at depot";
export const RETURN_DEPOT_NOTE_SK = "Technický stav stroja sa posudzuje pri kontrole na depe mateco. Prípadné poškodenia sa zdokumentujú pri tejto kontrole.";
export const RETURN_DEPOT_NOTE_EN = "The technical condition of the machine is assessed during the inspection at the mateco depot. Any damage will be documented during this inspection.";
// Poznámka pod checklistom vrátenia — len protokoly vrátené po 1.1.33 (bod 1 má príznak returnDepot), staré bez zmeny.
export const returnDepotNote = (checklist, en) => (checklist?.[0]?.returnDepot ? (en ? RETURN_DEPOT_NOTE_EN : RETURN_DEPOT_NOTE_SK) : "");
export function washMark(statusKey, i, item, en) {
  const s = item?.returnStatus;
  if (statusKey === "returnStatus" && i === 0 && s === "depo") return en ? RETURN_DEPOT_EN : RETURN_DEPOT_SK;
  if (statusKey !== "returnStatus" || i !== 1 || (s !== "problem" && s !== "ok")) return null;
  return `${en ? "Washing" : "Umytie"}: ${s === "problem" ? (en ? "yes" : "áno") : en ? "no" : "nie"}`;
}

// Nafta dotankovaná checkerom pri kontrole po vrátení (1.1.24, Rado 8 + c) — veta v protokole o vrátení nad podpismi.
// 0 L alebo bez údaja = žiadna veta. date: ISO dátum kontroly.
export function checkerRefuelLine(liters, date, en) {
  const n = Number(liters);
  if (liters == null || liters === "" || !(n > 0)) return "";
  const [y, m, d] = String(date || "").slice(0, 10).split("-");
  const day = !(y && m && d) ? "" : en ? fmtDateEn(date) : `${Number(d)}. ${Number(m)}. ${y}`;
  return en
    ? `Added after return at the depot (checker inspection${day ? ` ${day}` : ""}): diesel refuelled ${n} L`
    : `Doplnené po vrátení v depe (kontrola checkera${day ? ` ${day}` : ""}): dotankovaná nafta ${String(n).replace(".", ",")} L`;
}
