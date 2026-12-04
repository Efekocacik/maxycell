import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkEnv } from "@/lib/envRules";
import { cpanelDataDir } from "../../scripts/data-dir.mjs";

// A complete live configuration with the owner screen on: the DATA_DIR rule in envRules.ts applies to it.
const live = {
  WOO_URL: "https://shop.example",
  NEXT_PUBLIC_SITE_URL: "https://www.maxycell.com.tr",
  ORDER_COOKIE_SECRET: "9f3c1ab2e47d58606b7cf4d1a2e9830b5c46d7e18f0a2b3c4d5e6f708192a3b4",
  HEALTH_TOKEN: "7a1c9e03b5d24f68a0c3e5719b2d4f60a8c1e3b5d7f92046",
  MEMBERSHIP_WEBHOOK_URL: "https://hooks.example.com/abc",
  COMPANY_LEGAL_NAME: "x", COMPANY_TAX_OFFICE: "x", COMPANY_TAX_NO: "x", COMPANY_MERSIS: "x", COMPANY_ADDRESS: "x", COMPANY_EMAIL: "info@example.com", COMPANY_PHONE: "x",
  ADMIN_USERS: "baba@example.com:scrypt.16384.8.1.AAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  ADMIN_SESSION_SECRET: "e2b7c4a91f0d3856b2a7e4c1d9f03b6a8c5e2d7f1a4b9c06",
};

describe("DATA_DIR default for the cPanel package (scripts/data-dir.mjs)", () => {
  it("derives /home/<CPANEL_USER>/maxycell-data, the path package:cpanel has always written", () => {
    expect(cpanelDataDir({ CPANEL_USER: "mxuser1" })).toBe("/home/mxuser1/maxycell-data");
    expect(cpanelDataDir({ CPANEL_USER: " mxuser1 " })).toBe("/home/mxuser1/maxycell-data");
    expect(cpanelDataDir({ CPANEL_USER: "mxuser1", DATA_DIR: "   " })).toBe("/home/mxuser1/maxycell-data"); // blank = unset, like envRules
  });

  it("never replaces a DATA_DIR that is set, even a wrong one (the check must still see it)", () => {
    expect(cpanelDataDir({ CPANEL_USER: "mxuser1", DATA_DIR: "/srv/maxycell" })).toBeUndefined();
    expect(cpanelDataDir({ CPANEL_USER: "mxuser1", DATA_DIR: "relative/dir" })).toBeUndefined();
  });

  it("derives nothing without CPANEL_USER", () => {
    expect(cpanelDataDir({})).toBeUndefined();
    expect(cpanelDataDir({ CPANEL_USER: "  " })).toBeUndefined();
  });

  it("derives nothing from a CPANEL_USER that is not a plain account name, so the missing folder is reported", () => {
    expect(cpanelDataDir({ CPANEL_USER: "mxuser1   # hosting hesabı" })).toBeUndefined();
    expect(cpanelDataDir({ CPANEL_USER: "../etc" })).toBeUndefined();
    expect(cpanelDataDir({ CPANEL_USER: "a/b" })).toBeUndefined();
    expect(cpanelDataDir({ CPANEL_USER: ".." })).toBeUndefined();
  });

  it("satisfies the live rule that the owner screen needs a data folder outside the app", () => {
    expect(checkEnv(live, { production: true }).map((i) => i.key)).toContain("DATA_DIR");
    expect(checkEnv({ ...live, DATA_DIR: cpanelDataDir({ CPANEL_USER: "mxuser1" }) }, { production: true })).toEqual([]);
  });
});

describe("npm run env:check applies the same default as package:cpanel", () => {
  const script = fileURLToPath(new URL("../../scripts/check-env.mjs", import.meta.url));
  // Only the given temp file and a bare environment are read: never the repo's own settings files.
  function envCheck(vars: Record<string, string>, args: string[], shell: Record<string, string> = {}) {
    const dir = mkdtempSync(path.join(os.tmpdir(), "mxc-envcheck-"));
    const file = path.join(dir, "live.env");
    writeFileSync(file, Object.entries(vars).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
    const env: NodeJS.ProcessEnv = { NODE_ENV: "test", PATH: process.env.PATH ?? "", ...shell };
    const r = spawnSync(process.execPath, [script, "--file", file, ...args], { cwd: dir, encoding: "utf8", env });
    return { status: r.status, out: r.stdout };
  }

  it("passes a live configuration whose DATA_DIR comes from CPANEL_USER, and says so without the value", () => {
    const r = envCheck({ ...live, CPANEL_USER: "mxuser1" }, ["--prod"]);
    expect(r.out).toContain("Veri     : CPANEL_USER'dan: /home/<CPANEL_USER>/maxycell-data");
    expect(r.out).not.toContain("✘ DATA_DIR");
    expect(r.out).toContain("\n0 hata");
    expect(r.out).not.toContain("mxuser1");
    expect(r.status).toBe(0);
  });

  it("takes CPANEL_USER from the shell too, as package:cpanel does", () => {
    const r = envCheck(live, ["--prod"], { CPANEL_USER: "mxuser1" });
    expect(r.out).not.toContain("✘ DATA_DIR");
    expect(r.status).toBe(0);
  });

  it("still refuses when neither DATA_DIR nor CPANEL_USER is given", () => {
    const r = envCheck(live, ["--prod"]);
    expect(r.out).toContain("✘ DATA_DIR");
    expect(r.out).toContain("Veri     : DATA_DIR yok");
    expect(r.status).toBe(1);
  });

  it("checks a DATA_DIR that is set as given, not the CPANEL_USER path", () => {
    const wrong = envCheck({ ...live, CPANEL_USER: "mxuser1", DATA_DIR: "relative/dir" }, ["--prod"]);
    expect(wrong.out).toContain("✘ DATA_DIR\n    Mutlak klasör yolu olmalı");
    expect(wrong.status).toBe(1);
    const right = envCheck({ ...live, CPANEL_USER: "mxuser1", DATA_DIR: "/srv/maxycell" }, ["--prod"]);
    expect(right.out).toContain("Veri     : DATA_DIR tanımlı");
    expect(right.status).toBe(0);
  });

  it("does not derive it for local development, where the app reads DATA_DIR only", () => {
    const r = envCheck({ ...live, CPANEL_USER: "mxuser1" }, []);
    expect(r.out).toContain("Veri     : DATA_DIR yok");
  });
});
