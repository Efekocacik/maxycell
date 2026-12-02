/**
 * The owner panel's look (theme and accent), kept per browser in a plain cookie so the server renders the right
 * colours on the first paint. Nothing here is a secret or a permission: an unknown value falls back to the default.
 */
export type PanelTheme = "light" | "dark";

export const PANEL_ACCENTS = [
  { id: "orman", label: "Orman", hex: "#1d7347" },
  { id: "maxycell", label: "Maxycell mavisi", hex: "#1559c4" },
  { id: "deniz", label: "Deniz", hex: "#0f766e" },
  { id: "kor", label: "Kor", hex: "#b1491d" },
] as const;
export type PanelAccent = (typeof PANEL_ACCENTS)[number]["id"];

export const UI_COOKIE = "mxc_admin_ui";
export const DEFAULT_UI = { theme: "light" as PanelTheme, accent: "orman" as PanelAccent };

/** "dark.maxycell" → { theme: "dark", accent: "maxycell" } */
export function parseUi(raw: string | undefined): { theme: PanelTheme; accent: PanelAccent } {
  const [t, a] = (raw ?? "").split(".");
  return {
    theme: t === "dark" ? "dark" : "light",
    accent: PANEL_ACCENTS.find((x) => x.id === a)?.id ?? DEFAULT_UI.accent,
  };
}

export const accentHex = (id: PanelAccent) => PANEL_ACCENTS.find((x) => x.id === id)?.hex ?? PANEL_ACCENTS[0].hex;
export const uiCookie = (theme: PanelTheme, accent: PanelAccent) => `${UI_COOKIE}=${theme}.${accent}; Path=/yonetim; Max-Age=31536000; SameSite=Strict`;
