import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const { loadSettings, parseSettings } = createRequire(import.meta.url)("../../scripts/cpanel-settings.cjs");

const quiet = { log: () => {}, error: () => {} };
function layout() {
  const home = mkdtempSync(path.join(os.tmpdir(), "mxc-home-"));
  const app = path.join(home, "maxycell");
  mkdirSync(path.join(app, "runtime"), { recursive: true });
  return { home, app };
}

describe("cPanel settings loader (app.js)", () => {
  it("reads the file kept in the home folder, which no update deletes", () => {
    const { home, app } = layout();
    writeFileSync(path.join(home, "maxycell-ayarlar.env"), "WOO_URL=https://shop.example\nHEALTH_TOKEN=abc\n");
    const env: Record<string, string> = {};
    const r = loadSettings(app, { env, home, log: quiet });
    expect(r.source).toBe("home");
    expect(env.WOO_URL).toBe("https://shop.example");
    expect(env.MAXYCELL_SETTINGS_SOURCE).toBe("home");
  });

  it("also finds a file left in the app folder by mistake", () => {
    const { home, app } = layout();
    writeFileSync(path.join(app, ".env.production.local"), "WOO_URL=https://shop.example\n");
    const env: Record<string, string> = {};
    expect(loadSettings(app, { env, home, log: quiet }).source).toBe("app");
    expect(env.WOO_URL).toBe("https://shop.example");
  });

  it("accepts the name a browser upload leaves behind (.txt)", () => {
    const { home, app } = layout();
    writeFileSync(path.join(home, "maxycell-ayarlar.env.txt"), "WOO_URL=https://shop.example\n");
    const env: Record<string, string> = {};
    expect(loadSettings(app, { env, home, log: quiet }).source).toBe("home");
  });

  it("never overrides the cPanel environment variables or the host's own wiring", () => {
    const { home, app } = layout();
    writeFileSync(path.join(home, "maxycell-ayarlar.env"), "WOO_URL=https://file.example\nPORT=1\nNODE_ENV=development\n");
    const env: Record<string, string> = { WOO_URL: "https://panel.example", PORT: "8080" };
    loadSettings(app, { env, home, log: quiet });
    expect(env.WOO_URL).toBe("https://panel.example");
    expect(env.PORT).toBe("8080");
    expect(env.NODE_ENV).toBeUndefined();
  });

  it("says so loudly when there is no settings file at all", () => {
    const { home, app } = layout();
    const errors: string[] = [];
    const env: Record<string, string> = {};
    expect(loadSettings(app, { env, home, log: { log: () => {}, error: (m: string) => errors.push(m) } }).source).toBe("none");
    expect(env.MAXYCELL_SETTINGS_SOURCE).toBe("none");
    expect(errors[0]).toMatch(/AYAR DOSYASI BULUNAMADI/);
  });

  it("leaves the runtime file to Next and reports it", () => {
    const { home, app } = layout();
    writeFileSync(path.join(app, "runtime", ".env.production.local"), "WOO_URL=https://shop.example\n");
    const env: Record<string, string> = {};
    expect(loadSettings(app, { env, home, log: quiet }).source).toBe("runtime");
    expect(env.WOO_URL).toBeUndefined();
  });

  it("skips an empty file instead of letting it hide the real one", () => {
    const { home, app } = layout();
    writeFileSync(path.join(home, "maxycell-ayarlar.env"), "# boş\n");
    writeFileSync(path.join(app, ".env.production.local"), "WOO_URL=https://shop.example\n");
    const env: Record<string, string> = {};
    expect(loadSettings(app, { env, home, log: quiet }).source).toBe("app");
    expect(env.WOO_URL).toBe("https://shop.example");
  });

  it("drops a trailing comment but keeps a # that belongs to the value", () => {
    expect(parseSettings("WOO_URL=https://shop.example  # mağaza\nTOKEN=ab#cd\n")).toEqual({ WOO_URL: "https://shop.example", TOKEN: "ab#cd" });
  });

  it("parses what editors and Windows produce: BOM, CRLF, quotes, comments, export", () => {
    const vars = parseSettings('﻿WOO_URL="https://shop.example"\r\n# yorum\r\nexport COMPANY_ADDRESS=\'Bir Sok. No:1\'\r\nEMPTY=\r\n');
    expect(vars).toEqual({ WOO_URL: "https://shop.example", COMPANY_ADDRESS: "Bir Sok. No:1", EMPTY: "" });
  });
});
