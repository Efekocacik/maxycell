import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { audit, AUDIT_FILE, AUDIT_FILE_OLD, isNoise, resetAuditThrottle, setAuditLimit, UNKNOWN_WHO, type AuditEvent } from "@/lib/adminAudit";

const lines = async (file: string) => (await readFile(file, "utf8").catch(() => "")).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);

describe("owner audit log", () => {
  let dir: string;
  const T0 = Date.parse("2026-12-04T10:00:00Z");
  const unknownFail: AuditEvent = { who: UNKNOWN_WHO, action: "login", result: "fail", ip: "198.51.100.1" };

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "mxc-audit-"));
    resetAuditThrottle();
  });
  afterEach(async () => {
    setAuditLimit();
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  it("rotates at the size cap instead of refusing: one older generation, never more, and every write lands", async () => {
    setAuditLimit(600);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    for (let i = 0; i < 40; i++) await audit({ who: "baba@example.com", action: "shipped", order: String(1000 + i), result: "ok" }, dir, T0 + i);
    expect((await readdir(dir)).sort()).toEqual([AUDIT_FILE_OLD, AUDIT_FILE].sort());
    const current = await lines(path.join(dir, AUDIT_FILE));
    const old = await lines(path.join(dir, AUDIT_FILE_OLD));
    expect(current.at(-1)).toMatchObject({ order: "1039", result: "ok" });
    // the two files hold the newest lines, in order, with nothing lost at the seam
    const orders = [...old, ...current].map((l) => Number(l.order));
    expect(orders).toEqual(orders.map((_, i) => 1040 - orders.length + i));
    expect((await stat(path.join(dir, AUDIT_FILE))).size).toBeLessThan(600 + 200);
    expect((await stat(path.join(dir, AUDIT_FILE))).mode & 0o777).toBe(0o600);
    expect(err).not.toHaveBeenCalled();
  });

  it("another process holding the rotation lock: the line still goes into the full file; a stale lock is cleared", async () => {
    setAuditLimit(600);
    const file = path.join(dir, AUDIT_FILE);
    await writeFile(file, `${JSON.stringify({ at: "x", who: "a", action: "logout", result: "ok", detail: "y".repeat(700) })}\n`, { mode: 0o600 });
    const lock = `${file}.lock`;
    await writeFile(lock, "");
    await audit({ who: "baba@example.com", action: "login", result: "ok" }, dir, T0);
    expect(await lines(file)).toHaveLength(2);
    expect((await readdir(dir)).includes(AUDIT_FILE_OLD)).toBe(false);
    // the lock was left behind by a crashed process
    const past = new Date(Date.now() - 5 * 60_000);
    await utimes(lock, past, past);
    await audit({ who: "baba@example.com", action: "logout", result: "ok" }, dir, T0 + 1);
    await audit({ who: "baba@example.com", action: "login", result: "ok" }, dir, T0 + 2);
    expect((await readdir(dir)).sort()).toEqual([AUDIT_FILE_OLD, AUDIT_FILE].sort());
    expect(await lines(file)).toEqual([expect.objectContaining({ action: "login", result: "ok" })]);
  });

  it("writes stranger login noise at most once a minute per kind, with the count left out; everything else always", async () => {
    const file = path.join(dir, AUDIT_FILE);
    for (let i = 0; i < 10; i++) await audit({ ...unknownFail, ip: `198.51.100.${i}` }, dir, T0 + i * 1000);
    for (let i = 0; i < 5; i++) await audit({ who: UNKNOWN_WHO, action: "login", result: "locked", ip: "198.51.100.1" }, dir, T0 + i * 1000);
    for (let i = 0; i < 4; i++) await audit({ who: "baba@example.com", action: "login", result: "locked", ip: "198.51.100.1" }, dir, T0 + i * 1000);
    for (let i = 0; i < 3; i++) await audit({ who: UNKNOWN_WHO, action: "login", result: "limited", ip: "198.51.100.1" }, dir, T0 + i * 1000);
    // never thinned: a wrong password for an owner account, successes, logouts, order actions, imports, Sentos
    for (let i = 0; i < 3; i++) await audit({ who: "baba@example.com", action: "login", result: "fail", ip: "198.51.100.1" }, dir, T0 + i);
    for (let i = 0; i < 3; i++) await audit({ who: "baba@example.com", action: "login", result: "ok", ip: "192.0.2.1" }, dir, T0 + i);
    await audit({ who: "baba@example.com", action: "logout", result: "ok" }, dir, T0);
    await audit({ who: "baba@example.com", action: "shipped", order: "101", result: "ok" }, dir, T0);
    await audit({ who: "baba@example.com", action: "import", result: "ok", detail: "scanned 3" }, dir, T0);
    await audit({ who: "baba@example.com", action: "sentos-sync", result: "ok", detail: "sent 1" }, dir, T0);
    let all = await lines(file);
    const count = (pred: (l: Record<string, unknown>) => boolean) => all.filter(pred).length;
    expect(count((l) => l.who === UNKNOWN_WHO && l.result === "fail")).toBe(1);
    expect(count((l) => l.who === UNKNOWN_WHO && l.result === "locked")).toBe(1);
    expect(count((l) => l.who === "baba@example.com" && l.result === "locked")).toBe(1);
    expect(count((l) => l.result === "limited")).toBe(1);
    expect(count((l) => l.who === "baba@example.com" && l.result === "fail")).toBe(3);
    expect(count((l) => l.result === "ok")).toBe(7);
    expect(all.some((l) => "suppressed" in l)).toBe(false);
    // a minute after the last written line of its kind, the next one says how many were left out
    await audit({ ...unknownFail, ip: "198.51.100.77" }, dir, T0 + 60_000);
    await audit({ ...unknownFail, ip: "198.51.100.78" }, dir, T0 + 61_000);
    all = await lines(file);
    expect(all.filter((l) => l.who === UNKNOWN_WHO && l.result === "fail")).toEqual([
      expect.objectContaining({ ip: "198.51.100.0" }),
      expect.objectContaining({ ip: "198.51.100.77", suppressed: 9 }),
    ]);
  });

  it("a count still pending once its minute has passed is written as a summary with the next line of any kind", async () => {
    const file = path.join(dir, AUDIT_FILE);
    const ownerLocked: AuditEvent = { who: "baba@example.com", action: "login", result: "locked", ip: "198.51.100.1" };
    const summaries = async () => (await lines(file)).filter((l) => l.summary);
    for (let i = 0; i < 6; i++) await audit({ ...unknownFail, ip: `198.51.100.${i}` }, dir, T0 + i * 1000);
    for (let i = 0; i < 3; i++) await audit(ownerLocked, dir, T0 + i * 1000);
    // within the minute nothing more is written
    await audit({ who: "baba@example.com", action: "logout", result: "ok" }, dir, T0 + 30_000);
    expect(await summaries()).toEqual([]);
    // the attack has stopped, so no line of the same kind comes; the next line of any kind brings the counts out
    await audit({ who: "baba@example.com", action: "shipped", order: "101", result: "ok" }, dir, T0 + 65_000);
    const at = new Date(T0 + 65_000).toISOString();
    expect((await lines(file)).slice(-3)).toEqual([
      { at, who: UNKNOWN_WHO, action: "login", result: "fail", summary: true, suppressed: 5 },
      { at, who: "baba@example.com", action: "login", result: "locked", summary: true, suppressed: 2 },
      expect.objectContaining({ action: "shipped", order: "101", result: "ok" }),
    ]);
    // written once; a summary counts as its kind's line for the minute, so the next one of that kind is left out again
    await audit({ who: "baba@example.com", action: "logout", result: "ok" }, dir, T0 + 66_000);
    await audit({ ...unknownFail, ip: "198.51.100.90" }, dir, T0 + 70_000);
    expect(await summaries()).toHaveLength(2);
    expect((await lines(file)).some((l) => l.ip === "198.51.100.90")).toBe(false);
    // a noise line that is itself left out brings out another kind's due count too
    const limited: AuditEvent = { who: UNKNOWN_WHO, action: "login", result: "limited", ip: "198.51.100.2" };
    await audit(limited, dir, T0 + 100_000);
    expect(await summaries()).toHaveLength(2);
    await audit({ ...limited, ip: "198.51.100.91" }, dir, T0 + 126_000);
    expect((await lines(file)).some((l) => l.ip === "198.51.100.91")).toBe(false);
    expect((await summaries()).slice(2)).toEqual([{ at: new Date(T0 + 126_000).toISOString(), who: UNKNOWN_WHO, action: "login", result: "fail", summary: true, suppressed: 1 }]);
  });

  it("classifies only stranger-made login lines as noise", () => {
    expect(isNoise(unknownFail)).toBe(true);
    expect(isNoise({ who: "baba@example.com", action: "login", result: "locked" })).toBe(true);
    expect(isNoise({ who: "baba@example.com", action: "login", result: "limited" })).toBe(true);
    expect(isNoise({ who: "baba@example.com", action: "login", result: "fail" })).toBe(false);
    expect(isNoise({ who: "baba@example.com", action: "login", result: "ok" })).toBe(false);
    expect(isNoise({ who: UNKNOWN_WHO, action: "import", result: "fail" })).toBe(false);
  });

  it("when the file can't be written, the platform log gets the lines within a per-minute budget", async () => {
    const notADir = path.join(dir, "file");
    await writeFile(notADir, "");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    for (let i = 0; i < 100; i++) await audit({ who: "baba@example.com", action: "shipped", order: String(i), result: "ok" }, notADir, T0 + i);
    expect(err).toHaveBeenCalledTimes(30);
    expect(String(err.mock.calls[0][2])).toContain('"order":"0"');
    await audit({ who: "baba@example.com", action: "logout", result: "ok" }, notADir, T0 + 61_000);
    expect(err).toHaveBeenCalledTimes(32);
    expect(String(err.mock.calls[30][0])).toContain("70 more lines");
    expect(String(err.mock.calls[31][2])).toContain('"action":"logout"');
  });
});
