# Maxycell Storefront

Maxycell New York düğme pil markası için headless e-ticaret vitrini. Next.js 16 (App Router), Tailwind v4,
GSAP animasyonları, zustand sepet, WooCommerce REST entegrasyonu ve kapıda ödeme.

## Hızlı başlangıç

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

`.env.example` dosyasını `.env.local` olarak kopyalayın. WooCommerce anahtarları boşsa site **yerel katalog + yerel sipariş kaydı** (`.data/orders.json`) ile çalışır.

## Yapı

| Yol | Açıklama |
| --- | --- |
| `src/data/products.ts` | 18 ürün: model, SKU, fiyat, eşdeğer kodlar, teknik özellikler, kullanım alanları |
| `src/data/categories.ts` | 3 kategori: Lityum CR, Alkalin AG, Özel Boy |
| `src/lib/woocommerce.ts` | WooCommerce `wc/v3` istemcisi (ürün okuma, sipariş oluşturma) |
| `src/lib/catalog.ts` | Yerel katalog üzerine canlı Woo fiyat/stok bindirme |
| `src/lib/orders.ts` | Sipariş oluşturma: Woo varsa Woo, yoksa `.data/orders.json` |
| `src/lib/shipping.ts` | Kargo eşiği, kapıda ödeme bedeli, ödeme yöntemleri |
| `src/store/cart.ts` | Kalıcı sepet (localStorage) |
| `src/app/api/orders` | `POST` sipariş uç noktası (doğrulama + fiyatlandırma sunucuda) |
| `src/app/api/products` | `GET` katalog uç noktası |
| `scripts/process-images.mjs` | Ham fotoğrafları kırpıp WebP'e çevirir |
| `scripts/sync-woocommerce.mjs` | Katalog + kategori + görselleri WooCommerce'e yazar |

Sayfalar: `/` · `/urunler` · `/urunler/[slug]` · `/kategori/[slug]` · `/sepet` · `/odeme` · `/siparis/[id]` · `/hakkimizda` · `/iletisim` · `/sss`

## WooCommerce (WordPress) entegrasyonu

Üç kademe vardır; her biri bir öncekinin üstüne eklenir:

| Kademe | Gerekli | Ne sağlar |
| --- | --- | --- |
| **0 · Yerel** | hiçbir şey | Paketli katalog, siparişler `.data/orders.json` |
| **1 · Store API (anahtarsız)** | `WOO_URL` | Canlı fiyat ve stok, herkese açık `wc/store/v1` uç noktasından (ör. `https://www.teknokalite.com`) |
| **2 · REST (anahtarlı)** | `WOO_URL` + `WOO_CONSUMER_KEY` + `WOO_CONSUMER_SECRET` | Siparişler WooCommerce'e `cod` / `bacs` / `iyzico` olarak düşer, kart ödemesi onaylanınca `set_paid` yapılır |

Uzak mağazadaki ürünler önce SKU ile, yoksa ürün adındaki model koduyla (ör. "Maxycell CR2032 … – 6 Adet") eşleştirilir; mevcut bir mağazanın kendi SKU'ları çalışmaya devam eder.

### Kurulum

1. WordPress'e WooCommerce kurun; **Ayarlar › Ödemeler**'de *Kapıda Ödeme (cod)* ve *Banka Havalesi (bacs)* yöntemlerini etkinleştirin.
2. **Ayarlar › Gelişmiş › REST API**'den *Okuma/Yazma* yetkili anahtar üretin (HTTPS zorunlu).
3. `.env.local` içine `WOO_URL`, `WOO_CONSUMER_KEY`, `WOO_CONSUMER_SECRET` yazın.
4. Vitrini yayınlayın (görseller `NEXT_PUBLIC_SITE_URL/products/...` adresinden okunur), ardından:

   ```bash
   node scripts/sync-woocommerce.mjs --dry-run   # önizleme
   node scripts/sync-woocommerce.mjs             # kategorileri ve 18 ürünü (2'şer görselle) oluştur/güncelle
   ```

Fiyat ve stok 5 dakikalık önbellekle WooCommerce'den okunur; WooCommerce'in kendi sipariş e-postaları çalışır.

### WordPress nerede barınmalı?

Önerilen kurulum: **Next.js vitrini `www.maxycell.com.tr`'de (Vercel), WordPress + WooCommerce `panel.maxycell.com.tr` alt alanında** (mevcut WordPress barındırıcınız). İki sistem yalnızca REST API üzerinden konuşur; WordPress'in temasının görünmesine gerek yoktur. Alternatif olarak mevcut **teknokalite.com** WooCommerce'i doğrudan arka uç olarak kullanılabilir (Store API eşleşmesi test edildi; sipariş için o sitenin REST anahtarı gerekir).

### Yerel test ortamı (Docker)

Entegrasyon gerçek bir WooCommerce'e karşı test edildi: `docker compose` ile MariaDB + WordPress + WP-CLI, WooCommerce kurulumu, `cod`/`bacs` etkin, katalog senkronu (18 ürün, 36 görsel) ve sipariş oluşturma. Aynı ortamı kurmak için `docs/local-woocommerce.md` dosyasına bakın.

## Kredi kartı: iyzico Checkout Form

1. https://sandbox-merchant.iyzipay.com (test) ya da https://merchant.iyzipay.com (canlı) hesabından API anahtarı alın.
2. `.env.local`: `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL` (sandbox: `https://sandbox-api.iyzipay.com`, canlı: `https://api.iyzipay.com`).
3. Anahtar yoksa ödeme adımında "Kredi / Banka Kartı" seçeneği **Yakında** etiketiyle pasif görünür.

Akış: `/api/payments/iyzico/init` → bekleyen sipariş + iyzico ödeme sayfası URL'si → müşteri iyzico'da 3D Secure ile öder → iyzico `/api/payments/iyzico/callback` adresine `token` gönderir → sonuç doğrulanır, sipariş `processing` + ödendi olarak işaretlenir → `/siparis/[id]`. Taksit: 1-2-3-6 (iyzico panelinden değiştirilebilir). PayTR istenirse aynı iki uç nokta PayTR iframe API'siyle değiştirilir.

## maxycell.com.tr'ye yayınlama

Alan adı şu an DNS'te çözümlenmiyor; yayın için iki yol:

- **Vercel** (önerilen): projeyi import edin, env değişkenlerini girin, `www.maxycell.com.tr` için CNAME → `cname.vercel-dns.com`.
- **Aynı sunucuda WordPress + Next.js**: WordPress `shop.maxycell.com.tr` ya da `/wp` altında kalır; Next.js `www` kökünü karşılar (reverse proxy).

## Yer tutucular (canlıya almadan önce)

- Fiyatlar 12 Ekim 2026'da **teknokalite.com**'daki Maxycell listesinden alındı (`src/data/products.ts`); AG13/AG10/AG12/AG9/CR1632 orada olmadığı için seriye göre konumlandırıldı. WooCommerce bağlanınca canlı fiyat bunları ezer.
- `src/app/iletisim/page.tsx` telefon/WhatsApp/e-posta.
- Kargo ücreti, ücretsiz kargo eşiği ve kapıda ödeme bedeli `src/lib/shipping.ts`.
