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
      if (izKey.startsWith("sandbox-")) add("warn", "IYZICO_BASE_URL", "Canlıda sandbox anahtarı kullanılıyor; gerçek tahsilat için canlı anahtar ve https://api.iyzipay.com girin.");
      else add("error", "IYZICO_BASE_URL", "Canlı anahtar girilmiş ama adres sandbox; https://api.iyzipay.com olmalı.");
    }
    if (wooUrl && !(wooKey && wooSecret)) {
      add("error", "WOO_CONSUMER_KEY", "iyzico anahtarı var ama WooCommerce REST anahtarı yok: ödenen siparişler mağazada 'ödendi' olarak işaretlenemez.");
    }
  }
  if (e.IYZICO_CHECKOUT?.trim() === "onsite") {
    add("warn", "IYZICO_CHECKOUT", "Kart formu sitede: kart verisi sunucudan geçer (PCI SAQ D). Boş bırakırsanız iyzico'nun güvenli sayfası kullanılır.");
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

  // 7. Prices / numbers
  for (const key of ["NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD", "NEXT_PUBLIC_SHIPPING_FEE", "NEXT_PUBLIC_COD_FEE"]) {
    if (has(e[key]) && !Number.isFinite(Number(e[key]))) add("error", key, "Sayı olmalı (örn. 59.9).");
  }

  // 8. Legal details required by iyzico / Turkish e-commerce law
  const company = ["COMPANY_LEGAL_NAME", "COMPANY_TAX_OFFICE", "COMPANY_TAX_NO", "COMPANY_ADDRESS", "COMPANY_PHONE"].filter((k) => !has(e[k]));
  if (company.length) add("warn", company[0], `Yasal sayfalarda yer tutucu görünür; eksik: ${company.join(", ")}.`);

  return out;
}

/** Plain summary for CLI output and tests. */
export const hasErrors = (issues: EnvIssue[]) => issues.some((i) => i.level === "error");
