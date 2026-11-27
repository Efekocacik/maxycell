// Loads the site settings before Next starts (copied into the cPanel package as settings.cjs, used by app.js).
//
// Why: an update replaces the whole runtime/ folder, and with it runtime/.env.production.local. The site then starts
// without WOO_URL and refuses every order. A settings file kept OUTSIDE the app folder survives every update, so this
// looks there first. The first file found wins; values already in the environment (cPanel "Environment variables")
// are never overwritten. Next still reads runtime/.env.production.local on top, again without overwriting.
"use strict";
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS on purpose: Passenger loads it with require() */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const NAMES = ["maxycell-ayarlar.env", "maxycell-ayarlar.env.txt", "maxycell-ayarlar.txt"];
// Set by the host; a settings file must never change how the process is wired.
const RESERVED = new Set(["NODE_ENV", "PORT", "HOSTNAME", "PATH", "HOME", "USER", "PWD", "NODE_OPTIONS", "NODE_PATH", "NODE_TLS_REJECT_UNAUTHORIZED", "NODE_EXTRA_CA_CERTS", "LD_PRELOAD", "LD_LIBRARY_PATH"]);

function parseSettings(text) {
  const vars = {};
  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) v = v.slice(1, -1);
    // Unquoted values may carry a trailing "  # note", as in dotenv; a # without a space before it is part of the value.
    else v = v.replace(/\s+#.*$/, "");
    vars[m[1]] = v;
  }
  return vars;
}

/** Where a settings file is looked for, most durable first. */
function candidates(appRoot, env = process.env, home = os.homedir()) {
  const list = [];
  if (env.MAXYCELL_SETTINGS) list.push({ file: env.MAXYCELL_SETTINGS, source: "MAXYCELL_SETTINGS" });
  for (const n of NAMES) list.push({ file: path.join(home, n), source: "home" });
  for (const n of NAMES) list.push({ file: path.join(appRoot, n), source: "app" });
  list.push({ file: path.join(appRoot, ".env.production.local"), source: "app" });
  return list;
}

function loadSettings(appRoot, { env = process.env, home = os.homedir(), log = console } = {}) {
  const runtimeFile = path.join(appRoot, "runtime", ".env.production.local");
  for (const c of candidates(appRoot, env, home)) {
    let text;
    try {
      text = fs.readFileSync(c.file, "utf8");
    } catch (err) {
      // Missing is normal; anything else (no permission…) must be visible, or the site starts without its settings silently.
      if (err.code !== "ENOENT") log.error(`[maxycell] ayar dosyası okunamadı: ${c.file} (${err.code})`);
      continue;
    }
    const vars = parseSettings(text);
    if (!Object.keys(vars).length) {
      log.error(`[maxycell] ayar dosyası boş ya da okunamayan biçimde: ${c.file}; sonraki konuma bakılıyor`);
      continue;
    }
    let applied = 0;
    for (const [k, v] of Object.entries(vars)) {
      if (RESERVED.has(k) || (env[k] !== undefined && env[k] !== "")) continue;
      env[k] = v;
      applied++;
    }
    env.MAXYCELL_SETTINGS_SOURCE = c.source;
    log.log(`[maxycell] ayarlar yüklendi: ${c.file} (${applied} değer)`);
    return { file: c.file, source: c.source, applied };
  }
  if (fs.existsSync(runtimeFile)) {
    env.MAXYCELL_SETTINGS_SOURCE = "runtime";
    log.log(`[maxycell] ayarlar: ${runtimeFile} (güncellemede silinir; ${path.join(home, NAMES[0])} önerilir)`);
    return { file: runtimeFile, source: "runtime", applied: 0 };
  }
  if (env.WOO_URL) {
    env.MAXYCELL_SETTINGS_SOURCE = "environment";
    return { file: null, source: "environment", applied: 0 };
  }
  env.MAXYCELL_SETTINGS_SOURCE = "none";
  log.error(`[maxycell] AYAR DOSYASI BULUNAMADI. Siparişler kapalı kalır. ${path.join(home, NAMES[0])} dosyasını yükleyip uygulamayı yeniden başlatın.`);
  return { file: null, source: "none", applied: 0 };
}

module.exports = { loadSettings, parseSettings, candidates, NAMES };
