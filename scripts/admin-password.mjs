#!/usr/bin/env node
// Creates one owner-screen (/yonetim) login line for the settings file.
//
//   npm run admin:sifre                      asks for the e-mail and the password (twice, not shown on screen)
//   npm run admin:sifre -- baba@ornek.com    same, e-mail given
//
// Prints ONLY the line to paste into /home/<user>/maxycell-ayarlar.env (stdout). The password itself is never printed,
// written to a file or kept anywhere: only its scrypt hash is in the line. Prompts and hints go to stderr.
// The hashing code is the app's own (src/lib/adminPassword.ts, loaded through Node's type stripping).
import { stdin, stderr, stdout } from "node:process";

let lib;
try {
  lib = await import(new URL("../src/lib/adminPassword.ts", import.meta.url));
} catch (err) {
  stderr.write(`src/lib/adminPassword.ts yüklenemedi (Node 22.18+ gerekir): ${err.message}\n`);
  process.exit(1);
}

const say = (m) => stderr.write(m);

/** Piped input (tests, scripts): one line per answer. */
let piped;
async function pipedLine() {
  if (!piped) {
    let text = "";
    for await (const chunk of stdin) text += chunk;
    piped = text.split(/\r?\n/);
  }
  return piped.shift() ?? "";
}

function askVisible(question) {
  if (!stdin.isTTY) {
    say(question);
    return pipedLine();
  }
  return new Promise((resolve) => {
    say(question);
    let buf = "";
    const onData = (d) => {
      const s = d.toString("utf8");
      if (s.includes("\n") || s.includes("\r")) {
        buf += s.split(/[\r\n]/)[0];
        stdin.off("data", onData);
        stdin.pause();
        resolve(buf);
      } else buf += s;
    };
    stdin.resume();
    stdin.on("data", onData);
  });
}

/** Reads without echo: nothing typed appears on screen (not even stars). */
function askHidden(question) {
  if (!stdin.isTTY) {
    say(question);
    return pipedLine().then((v) => {
      say("\n");
      return v;
    });
  }
  return new Promise((resolve) => {
    say(question);
    let buf = "";
    stdin.setRawMode(true);
    stdin.resume();
    const done = (value) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
      say("\n");
      resolve(value);
    };
    const onData = (d) => {
      for (const ch of d.toString("utf8")) {
        if (ch === "\r" || ch === "\n") return done(buf);
        if (ch === "\u0003") {
          stdin.setRawMode(false);
          say("\nİptal edildi.\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") buf = buf.slice(0, -1);
        else if (ch >= " ") buf += ch;
      }
    };
    stdin.on("data", onData);
  });
}

let email = lib.normalizeEmail(process.argv[2] ?? "");
if (!email) email = lib.normalizeEmail(await askVisible("Giriş e-postası: "));
if (!lib.validEmail(email)) {
  say("Geçerli bir e-posta adresi yazın.\n");
  process.exit(1);
}

say(`Şifre en az ${lib.MIN_PASSWORD_LENGTH} karakter olmalı. Yazarken ekranda hiçbir şey görünmez.\n`);
const first = await askHidden("Şifre: ");
const problem = lib.passwordProblem(first, email);
if (problem) {
  say(`${problem}\n`);
  process.exit(1);
}
const second = await askHidden("Şifre (tekrar): ");
if (first !== second) {
  say("Şifreler aynı değil. Hiçbir şey üretilmedi.\n");
  process.exit(1);
}

const line = `ADMIN_USERS=${email}:${lib.hashPassword(first)}`;
say("\nAşağıdaki satırı ayar dosyasına (/home/<kullanıcı>/maxycell-ayarlar.env) ekleyin. Birden çok kişi varsa ADMIN_USERS=kayit1,kayit2 biçiminde virgülle birleştirin.\n");
say("ADMIN_SESSION_SECRET de gerekir (bir kez): openssl rand -hex 32. Ayrıntı: docs/yonetim.md\n\n");
stdout.write(line + "\n");
