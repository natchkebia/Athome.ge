import { ApiError } from "@/lib/api/client";

/**
 * #1: an individual is either a Georgian citizen (11-digit personal number) or a foreign citizen.
 * The backend field `citizenship` is an ISO 3166-1 alpha-2 code: "GE" (default) or the foreign country.
 */
export type Citizenship = "georgian" | "foreign";

// ISO 3166-1 alpha-2, without GE. Names come from Intl.DisplayNames in the UI language.
export const FOREIGN_COUNTRY_CODES = (
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
  "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
  "GA GB GD GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS " +
  "MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS " +
  "RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW " +
  "TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
).split(" ");

/** Backend value → UI state. Accepts "GE"/ISO codes and the older "georgian"/"foreign" spelling. */
export function parseCitizenship(value: unknown): { citizenship: Citizenship; country: string } {
  const raw = String(value ?? "").trim();
  const upper = raw.toUpperCase();
  if (!raw || upper === "GE" || raw.toLowerCase() === "georgian") return { citizenship: "georgian", country: "" };
  if (raw.toLowerCase() === "foreign") return { citizenship: "foreign", country: "" };
  return { citizenship: "foreign", country: FOREIGN_COUNTRY_CODES.includes(upper) ? upper : "" };
}

/** UI state → backend `citizenship` ("GE" or the foreign country's ISO code). */
export function citizenshipCode(citizenship: Citizenship, country: string) {
  return citizenship === "foreign" ? country.toUpperCase() : "GE";
}

export function countryOptions(locale: "ka" | "en") {
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames([locale, "en"], { type: "region" }); } catch { /* old browsers: show codes */ }
  return FOREIGN_COUNTRY_CODES
    .map((code) => ({ code, name: names?.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

export const GEORGIAN_PERSONAL_ID = /^\d{11}$/;
/** Foreign passport/ID: 4–30 printable Latin (ASCII) characters — letters, digits, space, "-", "/", ".", "#" ... — with at least 2 letters/digits. */
export const FOREIGN_PERSONAL_ID = /^[ -~]{4,30}$/;
const FOREIGN_MIN_ALNUM = 2;

export function normalizeCitizenship(value: unknown): Citizenship {
  return parseCitizenship(value).citizenship;
}

export function countryRequiredText(en: boolean) {
  return en ? "Select the country of citizenship" : "აირჩიეთ მოქალაქეობის ქვეყანა";
}

export function personalIdLabel(citizenship: Citizenship, en: boolean) {
  if (citizenship === "foreign") return en ? "Identification number" : "საიდენტიფიკაციო ნომერი";
  return en ? "Personal ID" : "პირადი ნომერი";
}

export function personalIdInputProps(citizenship: Citizenship) {
  return citizenship === "foreign"
    ? { inputMode: "text" as const, maxLength: 30, pattern: "[ -~]{4,30}", autoCapitalize: "characters" }
    : { inputMode: "numeric" as const, maxLength: 11, pattern: "[0-9]{11}" };
}

export function personalIdPlaceholder(citizenship: Citizenship, en: boolean, optional = false) {
  const suffix = optional ? (en ? ", optional" : ", არასავალდებულო") : "";
  return citizenship === "foreign"
    ? (en ? `Passport or ID number (4–30 characters${suffix})` : `პასპორტის ან ID-ის ნომერი (4–30 სიმბოლო${suffix})`)
    : (en ? `Personal ID (11 digits${suffix})` : `პირადი ნომერი (11 ციფრი${suffix})`);
}

/**
 * Georgian: digits only. Foreign: only line breaks/tabs are dropped — Georgian/Cyrillic letters stay in the field,
 * so validation shows a message instead of silently swallowing them.
 */
export function sanitizePersonalId(value: string, citizenship: Citizenship) {
  return citizenship === "foreign"
    ? value.replace(/[\t\r\n]+/g, " ").slice(0, 30)
    : value.replace(/\D/g, "").slice(0, 11);
}

/** Value sent to the backend: trimmed; a foreign number is upper-cased with repeated spaces collapsed (as the backend stores it). */
export function normalizePersonalId(value: string, citizenship: Citizenship) {
  const text = value.trim();
  return citizenship === "foreign" ? text.replace(/\s+/g, " ").toUpperCase() : text;
}

type PersonalIdFormat = "11_digits" | "4_30_latin_text";

export function personalIdErrorText(expected: PersonalIdFormat, en: boolean) {
  return expected === "4_30_latin_text"
    ? (en
      ? "Identification number: 4–30 characters — Latin letters, digits, space, hyphen and other symbols."
      : "საიდენტიფიკაციო ნომერი: 4–30 სიმბოლო — ლათინური ასოები, ციფრები, სივრცე, ტირე და სხვა ნიშნები.")
    : (en ? "Personal ID must contain 11 digits" : "პირადი ნომერი უნდა იყოს 11 ციფრი");
}

/** Returns an error message, or null when the value is valid for the chosen citizenship. */
export function validatePersonalId(value: string, citizenship: Citizenship, en: boolean): string | null {
  const text = value.trim();
  if (citizenship === "foreign") {
    const normalized = normalizePersonalId(text, citizenship);
    const alnum = normalized.replace(/[^A-Z0-9]/g, "").length;
    return FOREIGN_PERSONAL_ID.test(normalized) && alnum >= FOREIGN_MIN_ALNUM ? null : personalIdErrorText("4_30_latin_text", en);
  }
  return GEORGIAN_PERSONAL_ID.test(text) ? null : personalIdErrorText("11_digits", en);
}

/**
 * Backend 409 INVALID_PERSONAL_NUMBER: its `message` already names the expected format, so it is shown as is;
 * `details.expected` / the local text are only the fallback. null for any other error.
 */
export function personalIdApiErrorText(error: unknown, en: boolean): string | null {
  if (!(error instanceof ApiError) || error.code !== "INVALID_PERSONAL_NUMBER") return null;
  if (error.message && !/^API request failed/.test(error.message)) return error.message;
  const body = error.details && typeof error.details === "object" ? error.details as Record<string, unknown> : {};
  const nested = body.details && typeof body.details === "object" ? body.details as Record<string, unknown> : {};
  const expected = String(nested.expected ?? body.expected ?? "");
  return personalIdErrorText(/^4_30/.test(expected) ? "4_30_latin_text" : "11_digits", en);
}
