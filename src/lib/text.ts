/**
 * Text hygiene for everything a visitor types. Pure TypeScript (used by the validators on both sides).
 *  - control, zero-width and bidi-override characters are removed (invisible text, spoofed order notes)
 *  - angle brackets are dropped: no name or address needs them, and they are the start of stored-XSS payloads in
 *    admin screens and emails that render these fields
 */
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁤﻿]/g;

export const plain = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(INVISIBLE, "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Same, but keeps line breaks (free-text notes). */
export const plainMultiline = (v: unknown, max: number) =>
  typeof v === "string"
    ? v.replace(INVISIBLE, (c) => (c === "\u000A" ? c : "")).replace(/[<>]/g, "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max)
    : "";

/**
 * Spreadsheets (Google Sheets, Excel) run cells that start with = + - @ as formulas. A visitor-supplied
 * "=IMPORTXML(...)" would execute inside the owner's sheet; a leading apostrophe turns it into plain text.
 */
export const sheetSafe = (v: unknown) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export const sheetSafeRecord = (record: object): Record<string, unknown> =>
  Object.fromEntries(Object.entries(record).map(([k, v]) => [k, sheetSafe(v)]));
