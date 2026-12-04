/**
 * Environment rules, shared by the app (/api/health), the CLI (`npm run env:check`) and the unit tests.
 * Pure TypeScript with no imports so Node can run it directly (type stripping) without a build step.
 *
 * Only variable NAMES and plain-language messages are produced here, never values, so the result is safe to log.
 */
export type EnvLevel = "error" | "warn";
export interface EnvIssue {
  level: EnvLevel;
  key: string;
  message: string;
}

export type EnvSource = Record<string, string | undefined>;

const has = (v: string | undefined) => Boolean(v && v.trim());

/** True for names that must never reach the browser bundle: NEXT_PUBLIC_* values are inlined into client JS. */
const looksSecret = /(SECRET|TOKEN|PASSWORD|PRIVATE|API_?KEY|CONSUMER_KEY)/i;

/**
 * A secret that is long enough on paper but guessable in practice: few distinct characters ("aaaa…", "abababab…"),
 * a keyboard run, or an obvious word. Real secrets come from `openssl rand -hex 32`.
 */
export function weakSecret(value: string): boolean {
  const v = value.trim();
  if (new Set(v).size < Math.min(10, Math.ceil(v.length / 4))) return true;
  if (/^(.{1,6})\1+$/.test(v)) return true;
  return /(password|parola|sifre|şifre|secret|changeme|degistir|example|ornek|test|admin|qwerty|123456|maxycell)/i.test(v);
}

/** Company details a live site cannot be built without. Mirrors REQUIRED_FOR_LIVE in src/data/company.ts. */
export const COMPANY_REQUIRED = ["COMPANY_LEGAL_NAME", "COMPANY_TAX_OFFICE", "COMPANY_TAX_NO", "COMPANY_MERSIS", "COMPANY_ADDRESS", "COMPANY_EMAIL", "COMPANY_PHONE"] as const;

/** ISO 7064 mod-97 over the rearranged IBAN, in chunks so it needs no BigInt. */
function ibanChecksumOk(iban: string): boolean {
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (let i = 0; i < digits.length; i += 7) rest = Number(String(rest) + digits.slice(i, i + 7)) % 97;
  return rest === 1;
}

export interface EnvContext {
  /** Treat the environment as the live site (stricter rules). */
  production: boolean;
}

export function checkEnv(e: EnvSource, ctx: EnvContext): EnvIssue[] {
  const out: EnvIssue[] = [];
  const add = (level: EnvLevel, key: string, message: string) => out.push({ level, key, message });
  const live = ctx.production;

  // 1. Secrets must not be exposed through NEXT_PUBLIC_*
  for (const key of Object.keys(e)) {
    if (key.startsWith("NEXT_PUBLIC_") && looksSecret.test(key) && has(e[key])) {
      add("error", key, "NEXT_PUBLIC_ ile başlayan değişkenler tarayıcıya gömülür; gizli değer bu adla saklanamaz. Önekini kaldırın.");
    }
  }

  // 2. Site address
  const site = e.NEXT_PUBLIC_SITE_URL?.trim();
  if (!site) {
    if (live) add("warn", "NEXT_PUBLIC_SITE_URL", "Tanımlı değil; varsayılan https://www.maxycell.com.tr kullanılır. 3D Secure dönüşü için açıkça girin.");
  } else if (!/^https?:\/\/[^/\s]+$/.test(site)) {
    add("error", "NEXT_PUBLIC_SITE_URL", "Sonunda / ve yol olmadan yazın, örn. https://www.maxycell.com.tr");
  } else if (live && !site.startsWith("https://")) {
    add("error", "NEXT_PUBLIC_SITE_URL", "Canlıda https:// ile başlamalı (ödeme dönüşü ve çerezler için).");
  } else if (live && !site.startsWith("https://www.")) {
    add("warn", "NEXT_PUBLIC_SITE_URL", "Kanonik adres https://www.maxycell.com.tr olmalı.");
  }

  // 3. Own secrets
  const cookieSecret = e.ORDER_COOKIE_SECRET?.trim() ?? "";
  if (!cookieSecret) {
    if (live) add("error", "ORDER_COOKIE_SECRET", "Eksik: sipariş onay sayfası çerez imzası için gerekli. `openssl rand -base64 48` ile üretin.");
  } else if (cookieSecret.length < 32) {
    add(live ? "error" : "warn", "ORDER_COOKIE_SECRET", "En az 32 karakter olmalı.");
  } else if (weakSecret(cookieSecret)) {
    add(live ? "error" : "warn", "ORDER_COOKIE_SECRET", "Tahmin edilebilir görünüyor (az çeşit karakter, tekrar ya da bilinen sözcük). `openssl rand -hex 32` ile üretin.");
  }
  if (live && !has(e.HEALTH_TOKEN)) {
    add("warn", "HEALTH_TOKEN", "Tanımlı değil: /api/health canlıda yalnızca {ok:true} döner, ayrıntı görmek için bir jeton tanımlayın.");
  } else if (has(e.HEALTH_TOKEN) && e.HEALTH_TOKEN!.trim().length < 24) {
    add("warn", "HEALTH_TOKEN", "Çok kısa; en az 24 karakter kullanın (`openssl rand -hex 24`).");
  } else if (has(e.HEALTH_TOKEN) && weakSecret(e.HEALTH_TOKEN!)) {
    add(live ? "error" : "warn", "HEALTH_TOKEN", "Tahmin edilebilir görünüyor; `openssl rand -hex 24` ile üretin.");
  }
  if (cookieSecret && has(e.HEALTH_TOKEN) && cookieSecret === e.HEALTH_TOKEN!.trim()) {
    add("error", "HEALTH_TOKEN", "ORDER_COOKIE_SECRET ile aynı değer: birinin sızması ikisini birden açar. Farklı değerler kullanın.");
  }
  for (const [key, max] of [["TRUSTED_PROXY_HOPS", 5], ["ORDER_HOURLY_CAP", 100000]] as const) {
    if (has(e[key]) && !(Number.isInteger(Number(e[key])) && Number(e[key]) >= 1 && Number(e[key]) <= max)) add("error", key, `1 ile ${max} arasında tam sayı olmalı.`);
  }

  // 4. WooCommerce
  const wooUrl = e.WOO_URL?.trim();
  const wooKey = e.WOO_CONSUMER_KEY?.trim();
  const wooSecret = e.WOO_CONSUMER_SECRET?.trim();
  if (wooUrl && !/^https:\/\/[^/\s]+\/?$/.test(wooUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(wooUrl)) {
    add("error", "WOO_URL", "https:// ile başlayan mağaza adresi olmalı (yol eklemeyin).");
  }
  if (Boolean(wooKey) !== Boolean(wooSecret)) {
    add("error", "WOO_CONSUMER_KEY", "WOO_CONSUMER_KEY ve WOO_CONSUMER_SECRET birlikte girilmeli.");
  }
  if (wooKey && !wooKey.startsWith("ck_")) add("warn", "WOO_CONSUMER_KEY", "ck_ ile başlamalı.");
  if (wooSecret && !wooSecret.startsWith("cs_")) add("warn", "WOO_CONSUMER_SECRET", "cs_ ile başlamalı.");
  if ((wooKey || wooSecret) && !wooUrl) add("error", "WOO_URL", "REST anahtarı var ama WOO_URL yok.");
  if (live && !wooUrl) add("error", "WOO_URL", "Canlı sitede mağaza adresi yok: fiyat/stok canlı gelmez ve sipariş alınmaz. Ayar dosyası (runtime/.env.production.local) yüklenmemiş olabilir.");

  // 5. iyzico
  const izKey = e.IYZICO_API_KEY?.trim();
  const izSecret = e.IYZICO_SECRET_KEY?.trim();
  const izBase = e.IYZICO_BASE_URL?.trim() || "https://sandbox-api.iyzipay.com";
  const izProdHost = izBase.includes("://api.iyzipay.com");
  if (Boolean(izKey) !== Boolean(izSecret)) add("error", "IYZICO_API_KEY", "IYZICO_API_KEY ve IYZICO_SECRET_KEY birlikte girilmeli.");
  if (izKey && izSecret) {
    if (!/^https:\/\/(sandbox-)?api\.iyzipay\.com\/?$/.test(izBase)) add("error", "IYZICO_BASE_URL", "https://api.iyzipay.com (canlı) veya https://sandbox-api.iyzipay.com (test) olmalı.");
    if (izProdHost && (izKey.startsWith("sandbox-") || izSecret.startsWith("sandbox-"))) add("error", "IYZICO_API_KEY", "Anahtarlar sandbox, adres canlı: ikisi aynı ortamda olmalı.");
    if (!izProdHost && live) {
      if (izKey.startsWith("sandbox-")) {
        // Fake payments would show up as real orders. Refused unless the owner opts in knowingly (iyzico review); even then orders stay on hold.
        if (e.IYZICO_ALLOW_SANDBOX_ON_LIVE?.trim() === "1") add("warn", "IYZICO_ALLOW_SANDBOX_ON_LIVE", "Canlı sitede TEST anahtarı açık: kart siparişleri 'beklemede' kalır ve gönderilmemelidir. İnceleme bitince anahtarları canlıyla değiştirip bu değişkeni silin.");
        else add("error", "IYZICO_BASE_URL", "Canlı sitede sandbox (test) anahtarı var; kart ödemesi bu yüzden KAPALI. Canlı anahtar ve https://api.iyzipay.com girin (yalnızca bilinçli test için IYZICO_ALLOW_SANDBOX_ON_LIVE=1).");
      } else add("error", "IYZICO_BASE_URL", "Canlı anahtar girilmiş ama adres sandbox; https://api.iyzipay.com olmalı.");
    }
    if (wooUrl && !(wooKey && wooSecret)) {
      add("error", "WOO_CONSUMER_KEY", "iyzico anahtarı var ama WooCommerce REST anahtarı yok: ödenen siparişler mağazada 'ödendi' olarak işaretlenemez.");
    }
  }
  if (e.IYZICO_CHECKOUT?.trim() === "onsite") {
    if (live) add("error", "IYZICO_CHECKOUT", "Sitede kart formu canlıda kapalıdır (kart verisi sunucudan geçerdi, PCI SAQ D); yok sayılır ve iyzico'nun güvenli sayfası kullanılır. Değişkeni silin.");
    else add("warn", "IYZICO_CHECKOUT", "Kart formu sitede: kart verisi sunucudan geçer (PCI SAQ D). Boş bırakırsanız iyzico'nun güvenli sayfası kullanılır.");
  }
  if (has(e.IYZICO_ALLOW_SANDBOX_ON_LIVE) && !["0", "1"].includes(e.IYZICO_ALLOW_SANDBOX_ON_LIVE!.trim())) add("error", "IYZICO_ALLOW_SANDBOX_ON_LIVE", "0 ya da 1 olmalı.");
  // Reconciliation closes the orders of customers who paid but never came back; without it they wait for a human.
  const reconcileToken = (e.RECONCILE_TOKEN?.trim() || e.HEALTH_TOKEN?.trim()) ?? "";
  if (has(e.RECONCILE_TOKEN)) {
    if (e.RECONCILE_TOKEN!.trim().length < 24) add("warn", "RECONCILE_TOKEN", "Çok kısa; en az 24 karakter kullanın (`openssl rand -hex 24`).");
    else if (weakSecret(e.RECONCILE_TOKEN!)) add(live ? "error" : "warn", "RECONCILE_TOKEN", "Tahmin edilebilir görünüyor; `openssl rand -hex 24` ile üretin.");
    if (cookieSecret && cookieSecret === e.RECONCILE_TOKEN!.trim()) add("error", "RECONCILE_TOKEN", "ORDER_COOKIE_SECRET ile aynı değer: farklı değerler kullanın.");
  }
  if (izKey && izSecret && live && !reconcileToken) {
    add("warn", "RECONCILE_TOKEN", "Tanımlı değil (HEALTH_TOKEN da yok): ödeme yapıp siteye dönmeyen müşterilerin siparişleri otomatik kapanmaz. Bir jeton tanımlayıp cron ile /api/payments/iyzico/reconcile çağırın.");
  }
  if (has(e.IYZICO_SIMULATE) && e.IYZICO_SIMULATE !== "0") {
    add(live ? "error" : "warn", "IYZICO_SIMULATE", "Sahte kart ödemesi açık. Canlıda uygulama bunu yok sayar; yine de değişkeni silin.");
  }

  // 6. Membership (Privé) storage
  const hook = e.MEMBERSHIP_WEBHOOK_URL?.trim();
  if (hook && !/^https:\/\//.test(hook)) add("error", "MEMBERSHIP_WEBHOOK_URL", "https:// ile başlamalı.");
  const dealerHook = e.DEALER_WEBHOOK_URL?.trim();
  if (dealerHook && !/^https:\/\//.test(dealerHook)) add("error", "DEALER_WEBHOOK_URL", "https:// ile başlamalı.");
  if (has(e.DATA_DIR) && !e.DATA_DIR!.trim().startsWith("/")) add("error", "DATA_DIR", "Mutlak klasör yolu olmalı, örn. /home/kullanici/maxycell-data");
  if (!hook && !has(e.DATA_DIR) && live) add("warn", "MEMBERSHIP_WEBHOOK_URL", "Tanımlı değil: Privé davet kayıtları kalıcı saklanmaz. Bir webhook (Google Sheets, Zapier…) tanımlayın ya da paylaşımlı hostingde uygulama klasörünün DIŞINDA bir DATA_DIR verin.");

  // 6b. Owner screen (/yonetim) and its optional store key
  const adminUsers = e.ADMIN_USERS?.trim() ?? "";
  const adminSecret = e.ADMIN_SESSION_SECRET?.trim() ?? "";
  if (adminUsers) {
    const entries = adminUsers.split(",").map((s) => s.trim()).filter(Boolean);
    const bad = entries.filter((x) => !/^[^@\s:,]+@[^@\s:,]+\.[^@\s:,]+:scrypt\.\d+\.\d+\.\d+\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{32,}$/.test(x));
    if (!entries.length || bad.length) add("error", "ADMIN_USERS", `${bad.length || 1} kayıt okunamadı. Her kayıt "e-posta:scrypt…" biçiminde olmalı; satırı \`npm run admin:sifre\` çıktısından olduğu gibi kopyalayın.`);
    if (!adminSecret) add("error", "ADMIN_SESSION_SECRET", "ADMIN_USERS var ama oturum anahtarı yok: yönetim ekranı kapalı kalır. `openssl rand -hex 32` ile üretin.");
  }
  if (adminSecret) {
    if (adminSecret.length < 32) add("error", "ADMIN_SESSION_SECRET", "En az 32 karakter olmalı (`openssl rand -hex 32`).");
    else if (weakSecret(adminSecret)) add(live ? "error" : "warn", "ADMIN_SESSION_SECRET", "Tahmin edilebilir görünüyor; `openssl rand -hex 32` ile üretin.");
    for (const other of ["ORDER_COOKIE_SECRET", "HEALTH_TOKEN", "RECONCILE_TOKEN", "WOO_CONSUMER_SECRET", "WOO_ADMIN_SECRET", "IYZICO_SECRET_KEY", "SENTOS_API_SECRET"]) {
      if (has(e[other]) && e[other]!.trim() === adminSecret) add("error", "ADMIN_SESSION_SECRET", `${other} ile aynı değer: birinin sızması ikisini birden açar. Farklı değerler kullanın.`);
    }
  }
  const adminKey = e.WOO_ADMIN_KEY?.trim();
  const adminKeySecret = e.WOO_ADMIN_SECRET?.trim();
  if (Boolean(adminKey) !== Boolean(adminKeySecret)) add("error", "WOO_ADMIN_KEY", "WOO_ADMIN_KEY ve WOO_ADMIN_SECRET birlikte girilmeli.");
  if (adminKey && !adminKey.startsWith("ck_")) add("warn", "WOO_ADMIN_KEY", "ck_ ile başlamalı.");
  if (adminKeySecret && !adminKeySecret.startsWith("cs_")) add("warn", "WOO_ADMIN_SECRET", "cs_ ile başlamalı.");
  if ((adminKey || adminKeySecret) && !wooUrl) add("error", "WOO_URL", "Yönetim ekranı mağaza anahtarı var ama WOO_URL yok.");
  if ((adminKey || adminKeySecret) && !adminUsers) add("warn", "WOO_ADMIN_KEY", "Yönetim mağaza anahtarı var ama ADMIN_USERS yok: anahtar hiçbir yerde kullanılmaz.");
  if (has(e.WOO_ADMIN_WRITE) && !["0", "1"].includes(e.WOO_ADMIN_WRITE!.trim())) add("error", "WOO_ADMIN_WRITE", "0 ya da 1 olmalı.");
  if (e.WOO_ADMIN_WRITE?.trim() === "1" && !adminKey && !(wooKey && wooSecret)) add("warn", "WOO_ADMIN_WRITE", "Butonlar açık ama mağaza anahtarı yok (WOO_ADMIN_KEY/SECRET): butonlar görünmez.");

  // 6b. Sentos (orders filed under the "Maxycell" sales channel)
  const sentosUrl = e.SENTOS_URL?.trim();
  const sentosKey = e.SENTOS_API_KEY?.trim();
  const sentosSecret = e.SENTOS_API_SECRET?.trim();
  const sentosAny = Boolean(sentosUrl || sentosKey || sentosSecret);
  if (sentosAny && !(sentosUrl && sentosKey && sentosSecret)) add("error", "SENTOS_URL", "SENTOS_URL, SENTOS_API_KEY ve SENTOS_API_SECRET birlikte girilmeli (Sentos → Hesabım).");
  if (sentosUrl && !/^https:\/\/[a-z0-9-]+\.sentos\.com\.tr\/?$/i.test(sentosUrl)) add("error", "SENTOS_URL", "Sentos paneline girdiğiniz adres olmalı: https://<firma>.sentos.com.tr");
  if (sentosKey && sentosSecret && sentosKey === sentosSecret) add("error", "SENTOS_API_SECRET", "API Key ile aynı: Hesabım'daki iki farklı değeri girin.");
  if (has(e.SENTOS_ORDER_PUSH) && !["0", "1"].includes(e.SENTOS_ORDER_PUSH!.trim())) add("error", "SENTOS_ORDER_PUSH", "0 ya da 1 olmalı.");
  if (e.SENTOS_ORDER_PUSH?.trim() === "1") {
    if (!sentosAny) add("warn", "SENTOS_ORDER_PUSH", "Açık ama Sentos bilgileri yok: hiçbir şey gönderilmez.");
    if (!adminKey) add("warn", "SENTOS_ORDER_PUSH", "Açık ama WOO_ADMIN_KEY yok: siparişler mağazadan okunamadığı için Sentos'a gönderilmez.");
    if (!has(e.RECONCILE_TOKEN) && !has(e.HEALTH_TOKEN)) add("warn", "SENTOS_ORDER_PUSH", "Zamanlanmış görev parolası (RECONCILE_TOKEN ya da HEALTH_TOKEN) yok: ödenen kart/havale siparişleri yalnızca panelden gönderilir.");
  }
  for (const key of ["SENTOS_CHANNEL_ID", "SENTOS_WAREHOUSE_ID"]) {
    if (has(e[key]) && !/^[1-9]\d{0,9}$/.test(e[key]!.trim())) add("error", key, "Pozitif tam sayı olmalı (Sentos'taki kimlik numarası) ya da boş bırakın.");
  }

  // 6c. The owner screen's order log and audit trail and the record of what Sentos accepted are files in DATA_DIR.
  // Unset, that is <cwd>/.data, which in the cPanel package sits inside runtime/, and every update replaces runtime/:
  // the history would vanish silently. Not required locally, where .data is the intended place.
  const sentosPush = e.SENTOS_ORDER_PUSH?.trim() === "1";
  if (live && !has(e.DATA_DIR) && (adminUsers || sentosPush)) {
    const on = [adminUsers ? "Yönetim ekranı (ADMIN_USERS)" : "", sentosPush ? "Sentos gönderimi (SENTOS_ORDER_PUSH=1)" : ""].filter(Boolean).join(" ve ");
    add("error", "DATA_DIR", `${on} açık ama DATA_DIR yok: sipariş kaydı (admin-orders.jsonl), işlem geçmişi (admin-audit.jsonl) ve Sentos gönderim kaydı (sentos-orders.json) uygulama klasörünün içine (cPanel'de runtime/.data) yazılır ve her güncellemede silinir. Uygulama klasörünün DIŞINDA bir klasör açıp yolunu girin, örn. DATA_DIR=/home/<kullanıcı>/maxycell-data`);
  }

  // 7. Prices / numbers
  for (const key of ["NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD", "NEXT_PUBLIC_SHIPPING_FEE", "NEXT_PUBLIC_COD_FEE"]) {
    if (has(e[key]) && !Number.isFinite(Number(e[key]))) add("error", key, "Sayı olmalı (örn. 59.9).");
  }

  // 8. Legal details required by iyzico / Turkish e-commerce law
  // Same list as REQUIRED_FOR_LIVE in src/data/company.ts (a unit test keeps the two equal): a live build stops without them,
  // so env:check and package:cpanel must stop first, with the same names. Locally the pages just show [placeholders].
  const company = COMPANY_REQUIRED.filter((k) => !has(e[k]));
  if (company.length) {
    if (live) add("error", company[0], `Şirket bilgisi eksik: ${company.join(", ")}. Yasal sayfalar yer tutucuyla yayına çıkamaz; derleme de bu yüzden durur. .env.production.local içine yazıp yeniden paketleyin.`);
    else add("warn", company[0], `Yasal sayfalarda yer tutucu görünür; eksik: ${company.join(", ")}.`);
  }
  if (has(e.COMPANY_EMAIL) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.COMPANY_EMAIL!.trim())) add("error", "COMPANY_EMAIL", "Geçerli bir e-posta adresi olmalı (yasal sayfalarda ve yapılandırılmış veride yayımlanır).");

  // 9. Bank-transfer details on the order page (optional; the block only appears for a valid TR IBAN, see src/lib/bank.ts)
  const iban = e.COMPANY_IBAN?.replace(/\s+/g, "").toUpperCase() ?? "";
  if (iban) {
    if (!/^TR\d{24}$/.test(iban)) add("warn", "COMPANY_IBAN", "TR ile başlayan 26 karakterlik IBAN olmalı; aksi halde sipariş sayfasında havale bilgisi gösterilmez.");
    else if (!ibanChecksumOk(iban)) add("warn", "COMPANY_IBAN", "IBAN sağlama toplamı tutmuyor: yazım hatası olabilir. Müşteriler bu hesaba para göndereceği için bankanızdaki yazımla karşılaştırın.");
    if (!has(e.COMPANY_IBAN_HOLDER)) add("warn", "COMPANY_IBAN_HOLDER", "Hesap sahibi unvanı yok; havale bilgisinde görünmez. Vergi levhasındaki unvanla birebir aynı olmalı.");
  } else if (has(e.COMPANY_IBAN_HOLDER) || has(e.COMPANY_BANK_NAME)) {
    add("warn", "COMPANY_IBAN", "Banka adı ya da hesap sahibi girilmiş ama COMPANY_IBAN yok: havale bilgisi bloğu gösterilmez.");
  }

  return out;
}

/** Plain summary for CLI output and tests. */
export const hasErrors = (issues: EnvIssue[]) => issues.some((i) => i.level === "error");
