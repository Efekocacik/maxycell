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

1. WordPress'e WooCommerce kurun; **Ayarlar › Ödemeler**'de *Kapıda Ödeme (cod)* ve *Banka Havalesi (bacs)* yöntemlerini etkinleştirin.
2. **Ayarlar › Gelişmiş › REST API**'den *Okuma/Yazma* yetkili anahtar üretin.
3. `.env.local` içine `WOO_URL`, `WOO_CONSUMER_KEY`, `WOO_CONSUMER_SECRET` yazın.
4. Vitrini yayınlayın (görseller `NEXT_PUBLIC_SITE_URL/products/...` adresinden okunur), ardından:

   ```bash
   node scripts/sync-woocommerce.mjs --dry-run   # önizleme
   node scripts/sync-woocommerce.mjs             # kategorileri ve 18 ürünü oluştur/güncelle
   ```

Bundan sonra fiyat ve stok WooCommerce'den okunur (5 dk önbellek), siparişler `payment_method: cod | bacs` ile WooCommerce'e düşer ve WooCommerce'in kendi e-posta bildirimleri çalışır.

## maxycell.com.tr'ye yayınlama

Alan adı şu an DNS'te çözümlenmiyor; yayın için iki yol:

- **Vercel** (önerilen): projeyi import edin, env değişkenlerini girin, `www.maxycell.com.tr` için CNAME → `cname.vercel-dns.com`.
- **Aynı sunucuda WordPress + Next.js**: WordPress `shop.maxycell.com.tr` ya da `/wp` altında kalır; Next.js `www` kökünü karşılar (reverse proxy).

## Yer tutucular (canlıya almadan önce)

- Fiyatlar `src/data/products.ts` içinde tahmini; gerçek liste ile değiştirin.
- `src/app/iletisim/page.tsx` telefon/WhatsApp/e-posta.
- Kargo ücreti, ücretsiz kargo eşiği ve kapıda ödeme bedeli `src/lib/shipping.ts`.
