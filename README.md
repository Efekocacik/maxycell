# Maxycell Storefront

Maxycell New York düğme pil markası için headless e-ticaret vitrini. Next.js 16 (App Router), Tailwind v4,
motion (`motion/react`) ile kaydırma sahneleri, zustand sepet, WooCommerce REST entegrasyonu ve kapıda ödeme.

## Hızlı başlangıç

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

`.env.example` dosyasını `.env.local` olarak kopyalayın. WooCommerce anahtarları boşsa site **yerel katalog + yerel sipariş kaydı** (`.data/orders.json`) ile çalışır.

## Ana sayfa: kaydırmayla ilerleyen sahneler

Açık, düz ve minimal; kişilik harekette. Her sahne `motion/react` ile **tek bir kaydırma ilerlemesine** (`useScroll`) bağlı transform/opacity değerleriyle çalışır (`src/components/home/`):

| Sahne | Dosya | Kaydırdıkça ne olur |
| --- | --- | --- |
| 1 · Hero | `ScrollHero.tsx` | 240vh sabitlenmiş sahne: "Küçük hücre. / Büyük güç." satırları iki yana açılır, blister aradan büyüyerek çıkar, zemin kumdan lityum mavisine yıkanır, CR2032 altyazısı belirir |
| 2 · Aileler | `FamilyChapters.tsx` | 420vh tek sahne: zemin mavi → kırmızı → yeşil, başlık, açıklama, model çipleri ve ürün görseli bölümler arasında değişir; alttaki ray aktif bölümü gösterir |
| 3 · Seçilmiş modeller | `FeaturedRail.tsx` | Masaüstünde dikey kaydırma yatay şeridi sürer (sayaç + çizgi); telefonda yerel snap kaydırıcı |
| 4 · Manifesto | `Manifesto.tsx` | Cümlenin kelimeleri tek tek yanar |
| 5 · Rakamlar | `Stats.tsx` | Çizgiler çizilir, sayılar sayar |
| 6 · Mağaza geçişi | `ShopCta.tsx` | Koyu panel iç boşluklu karttan tam genişliğe açılır |
| 7 · Privé | `Membership.tsx` | Davet formu |

Azaltılmış hareket tercihi olanlarda sahneler sabit/yığılmış düzene döner.

### Sayfa geçişleri (ana sayfa → mağaza → ürün)

`src/components/ViewTransitions.tsx` her iç bağlantıyı tarayıcının **View Transitions API**'siyle sarar: sayfa yumuşakça solar ve yükselir; bir ürün kartına tıklanınca kartın fotoğrafı (`data-vt-image`) ürün sayfasındaki galeriye (`view-transition-name: product-image`) **kayarak dönüşür**. API'yi desteklemeyen tarayıcılar, azaltılmış hareket ve değiştirici tuşlu tıklamalar normal Next gezintisine düşer.

### Mağaza ve ürün sayfası

- `/urunler` ve `/kategori/*`: yapışkan filtre çubuğu (arama, aile, voltaj, sıralama); süzme kartları `layout` animasyonuyla yeniden dizer, kartlar kaydırdıkça yükselir.
- Ürün sayfası: galeri sağ sütun kayarken sabit kalır; alışveriş kutusu görüşten çıkınca alttan **yapışkan sepete ekle çubuğu** gelir.

Görseller: `scripts/process-images.mjs` ham fotoğrafları kırpıp WebP yapar; `scripts/cutout.mjs` gri stüdyo zeminini kaldırıp **saydam kesimler** (`front-cut-*.webp`, `back-cut-*.webp`) üretir. Kartlar ve sahneler bu kesimleri aile rengi zeminlerde gösterir.

Yazı tipi: yalnızca Geist (paket olarak kendi sunucumuzdan); build sırasında Google Fonts'a gidilmez.

## Güvenlik tabanı

- `next.config.ts`: CSP (tarayıcı yalnızca bu siteyle konuşur; mağaza arka ucunun adresi hiçbir başlıkta geçmez), HSTS, nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy; `X-Powered-By` kapalı.
- `src/lib/security.ts`: tüm POST uç noktalarında aynı-kaynak (Origin/Referer) kontrolü, IP başına kayan pencere hız sınırı (sipariş 12/dk, teklif 90/dk, üyelik 5/dk), gövde boyutu sınırı, bal küpü alanı. Hız sınırı sunucu örneği başınadır; küresel sınır için Redis gerekir (aşağıdaki veritabanı bölümü).
- **Sipariş sayfası gizliliği:** `/siparis/[id]` yalnızca siparişi veren tarayıcıda açılır. Sipariş numaraları tahmin edilebilir olduğundan, sipariş anında `ORDER_COOKIE_SECRET` ile HMAC imzalı, siparişe bağlı, 7 gün geçerli, httpOnly bir makbuz çerezi verilir (telefon, posta kodu, not içermez). Çerezi olmayan herkes, geçersiz numarayla aynı 404 sayfasını görür (`src/lib/orderCookie.ts`, `src/lib/signed.ts`).
- **Ödeme geri çağrıları:** iyzico dönüşünde ödemenin siparişin sepet kimliğine ve tutarına uyduğu doğrulanır; yalnızca ödenmemiş **kart** siparişleri "ödendi/başarısız" yapılabilir (kapıda ödeme ve tamamlanmış siparişlere dokunulamaz).
- **`/api/health`:** herkese yalnızca `{"ok":true}` döner. Ayrıntılı rapor (hangi entegrasyonlar açık, hangi ayar eksik) `HEALTH_TOKEN` ile, `Authorization: Bearer` başlığıyla açılır; adres satırındaki parametre kabul edilmez.
- **`/api/products`:** yalnızca vitrinde zaten görünen alanları (sku, ad, fiyat, stok) döner; dahili kimlik ve kaynak bilgisi yok, uçta önbelleklenir. `/api/quote` aynı istekleri 90 sn paylaşır, böylece her çağrı mağazada sepet açmaz.
- Sahte kart ödemesi (`IYZICO_SIMULATE`) yalnızca yerelde/CI'da çalışır; Vercel canlı dağıtımında (`VERCEL_ENV=production`) uygulama bu değişkeni yok sayar.
- Testler: `tests/unit/{security,secrets}.test.ts`, `tests/e2e/{landing,storefront,checkout}.spec.ts` (başlıklar, çapraz kaynak reddi, bal küpü, hız sınırı, sahte/yeniden oynatılan çerezler, kapalı health).

## Ortam değişkenleri

Tek kaynak: `.env.example` (üç bölüm: herkese açık / gizli / yalnızca yerel test). Kod `process.env`'e dağınık değil, `src/lib/env.ts` (sunucu, `server-only`) ve `src/lib/site.ts` (herkese açık adres) üzerinden okur; kurallar `src/lib/envRules.ts`'te tek yerdedir ve hem komut satırı hem canlı sağlık raporu aynı kuralları kullanır.

```bash
npm run env:check                 # .env + .env.local doğrula (geliştirme kuralları)
npm run env:check -- --prod       # canlı kuralları: ORDER_COOKIE_SECRET zorunlu, sahte ödeme yasak…
npm run health                    # yayındaki sitenin ayrıntılı raporu (HEALTH_TOKEN .env.local'dan okunur)
npm run health -- http://localhost:3000
```

| Kural | Neden |
| --- | --- |
| `NEXT_PUBLIC_` ile başlayan değer **herkese açıktır** | Tarayıcı paketine gömülür. Anahtar/şifre/jeton bu önekle yazılırsa `env:check` hata verir. |
| Gizli değerler Vercel'de **Sensitive** işaretlenir | Panelde ve CLI'da bir daha okunamaz; yalnızca çalışma anında uygulamaya verilir. |
| Gerçek değer dosyaya, sohbete, issue'ya yazılmaz | `.env.local` git'e girmez; `.env.example` yalnızca boş şablon içerir. |
| Anahtar sızdıysa **hemen yenile** | Git geçmişinden silmek yetmez; iyzico/WooCommerce panelinden anahtarı iptal edip yenisini girin. |

Gizli değişkenler: `ORDER_COOKIE_SECRET` (canlıda zorunlu), `HEALTH_TOKEN`, `WOO_URL`, `WOO_CONSUMER_KEY/SECRET`, `IYZICO_API_KEY/SECRET_KEY`, `MEMBERSHIP_WEBHOOK_URL`. Yeni bir değer üretmek: `openssl rand -hex 32`.

## Veritabanı gerekir mi?

**Şu an hayır.** Veri zaten kalıcı yerlerde duruyor:

| Veri | Nerede | Not |
| --- | --- | --- |
| Ürün, fiyat, stok | Mağazanın WooCommerce veritabanı | Siteye canlı okunur |
| Siparişler, müşteri | Aynı WooCommerce veritabanı | Mağaza panelinde, e-postaları oradan gider |
| Kart verisi | Hiçbir yerde | iyzico alır; sitede saklanmaz, loglanmaz |
| Sepet | Müşterinin tarayıcısı (`localStorage`) | Sunucuda tutulmaz |

Tek gerçek boşluk **Privé davet kayıtları**: Vercel'de dosya sistemi kalıcı değildir. En hızlı çözüm veritabanı değil, `MEMBERSHIP_WEBHOOK_URL` (Google Sheets/Apps Script, Zapier, Make). Veritabanı **şu durumlarda** eklenir: üyelik/hesap/sipariş geçmişi sayfaları, küresel hız sınırı, kendi sipariş kaydınız (mağazadan bağımsız), stok rezervasyonu. O zaman Vercel Marketplace'ten Neon (Postgres) ya da Upstash (Redis) bağlanır; `DATABASE_URL`/`UPSTASH_*` değişkenleri `src/lib/env.ts`'e eklenir.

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
| `src/app/api/quote` | `POST` ödeme adımı toplamları (mağaza kargo tarifesiyle) |
| `src/app/api/membership` | `POST` Privé davet isteği |
| `src/lib/security.ts` | Aynı-kaynak, hız sınırı, bal küpü |
| `src/components/ui/` | shadcn tarzı bileşenler (`works-wheel`) |
| `src/components/luxe/` | Lüks landing bölümleri |
| `scripts/process-images.mjs` | Ham fotoğrafları kırpıp WebP'e çevirir |
| `scripts/sync-woocommerce.mjs` | Katalog + kategori + görselleri WooCommerce'e yazar |

Sayfalar: `/` · `/urunler` · `/urunler/[slug]` · `/kategori/[slug]` · `/sepet` · `/odeme` · `/siparis/[id]` · `/hakkimizda` · `/iletisim` · `/sss`

## WooCommerce (WordPress) entegrasyonu

Üç kademe vardır; her biri bir öncekinin üstüne eklenir:

| Kademe | Gerekli | Ne sağlar |
| --- | --- | --- |
| **0 · Yerel** | hiçbir şey | Paketli katalog, siparişler `.data/orders.json` |
| **1 · Store API (anahtarsız)** | `WOO_URL` | Canlı fiyat ve stok, herkese açık `wc/store/v1` uç noktasından (ör. `https://magazaniz.example.com`) |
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

Önerilen kurulum: **Next.js vitrini `www.maxycell.com.tr`'de (Vercel), WordPress + WooCommerce `panel.maxycell.com.tr` alt alanında** (mevcut WordPress barındırıcınız). İki sistem yalnızca REST API üzerinden konuşur; WordPress'in temasının görünmesine gerek yoktur. Alternatif olarak mevcut **ortak mağaza** WooCommerce'i doğrudan arka uç olarak kullanılabilir (Store API eşleşmesi test edildi; sipariş için o sitenin REST anahtarı gerekir).

### Yerel test ortamı (Docker)

Entegrasyon gerçek bir WooCommerce'e karşı test edildi: `docker compose` ile MariaDB + WordPress + WP-CLI, WooCommerce kurulumu, `cod`/`bacs` etkin, katalog senkronu (18 ürün, 36 görsel) ve sipariş oluşturma. Aynı ortamı kurmak için `docs/local-woocommerce.md` dosyasına bakın.

## Tasarım sistemi (açık, düz, hareket odaklı)

Tek açık tema (`src/app/globals.css` tokenları): sıcak kırık beyaz zemin, beyaz yüzeyler, ince çizgiler, tek mavi vurgu; ailelerin renkleri (mavi / kırmızı / yeşil) yalnızca kaydırmayla geçiş yapan yumuşak zemin tonlarıdır. İlkeler `nextlevelbuilder/ui-ux-pro-max-skill` rehberinden: görünüm başına en fazla 1-2 hareketli öğe, süs amaçlı sürekli animasyon yok, yalnızca `transform`/`opacity`, azaltılmış hareket (`MotionConfig reducedMotion="user"`), 44 px dokunma hedefi, görünür odak halkası.

| Parça | Dosya |
| --- | --- |
| Hareket tokenları (süreler, eğriler, yaylar) | `src/lib/motion.ts` |
| Okuma çizgisi, menü hapı (`layoutId`) | `src/components/Header.tsx` |
| Sepete uçan nokta | `FlyToCart.tsx` + `AddToCartButton.tsx` |
| Sepet çekmecesi / sayfası / ödeme özeti (aynı satır animasyonları, sayan fiyatlar) | `CartDrawer.tsx`, `CartPage.tsx`, `CheckoutForm.tsx`, `AnimatedNumber.tsx` |
| Kaydırmayla belirme | `Reveal.tsx` |

Tek nabızlı buton kuralı: yalnızca ana eylemde (`btn-pulse`: hero, ürün sayfası, sepet/ödeme).

## Alan adı: durum, bağlama ve (gerekirse) satın alma

**Durum**: `maxycell.com.tr` zaten kayıtlı (24 Nis 2026 → 23 Nis 2031, TRABİS'te "Active"); nameserver'lar `ns1/ns2.veridyen.com`. Yani yeniden satın almaya gerek yok, yalnızca DNS'i Vercel'e yönlendirmek gerekiyor. Vercel projesinde `maxycell.com.tr` ve `www.maxycell.com.tr` ekli; kanonik adres **www**, kök adres kodda 308 ile www'ye yönleniyor.

**Yol A (önerilen, en kısa): nameserver'ı Vercel'e verin.** Alan adını aldığınız firmanın (Veridyen) müşteri panelinde: Alan Adlarım → maxycell.com.tr → Nameserver/DNS Yönetimi → `ns1.vercel-dns.com` ve `ns2.vercel-dns.com`. `.com.tr` değişiklikleri TRABİS üzerinden gittiği için 15 dakika ile 24 saat sürebilir. Dikkat: alan adında e-posta (MX) ya da başka bir servis kullanılıyorsa nameserver değişince o kayıtlar düşer; önce Yol B'yi seçin.

**Yol B: nameserver'ı değiştirmeden kayıt ekleyin.** Veridyen'in DNS bölgesinde: `@` için **A** `76.76.21.21` ve `www` için **CNAME** `cname.vercel-dns.com`. E-posta kayıtlarına dokunmaz.

**Doğrulama**: `npm run domain:check` DNS kayıtlarını, iki adresin HTTPS yanıtını, kök→www yönlendirmesini ve `/api/health` durumunu tek ekranda gösterir. SSL sertifikasını Vercel kayıtlar doğrulanınca otomatik verir.

**Sıfırdan alan adı almak isterseniz**: `.com.tr` için TRABİS'e akredite bir firmadan (Veridyen, Natro, Turhost, İsimtescil, GoDaddy TR gibi) başvurulur; kimlik ya da vergi levhası doğrulaması istenir ve ticari ünvanla eşleşmesi gerekir. `.com` ise herhangi bir kayıt firmasından ya da `vercel domains buy` ile alınabilir. Alındıktan sonra yukarıdaki Yol A/B aynen geçerlidir ve `NEXT_PUBLIC_SITE_URL` yeni alan adına çevrilir.

**Alan adı bağlanınca otomatik çalışanlar**: canonical/sitemap/robots adresleri (`NEXT_PUBLIC_SITE_URL`), iyzico 3D Secure dönüşü (`https://www.maxycell.com.tr/api/payments/iyzico/3ds-callback`), güvenlik başlıkları (HSTS). `info@maxycell.com.tr` gibi e-posta kutuları için ayrıca bir e-posta sağlayıcısının MX kayıtları gerekir (Google Workspace, Zoho vb.).

## Canlıya alma: ödeme ve alan adı

Kontrol: **`https://www.maxycell.com.tr/api/health`** — hangi entegrasyonun açık olduğunu ve eksikleri (`warnings`) gösterir, sır içermez.

1. **Alan adı**: kayıt panelinde nameserver'ları `ns1.vercel-dns.com` / `ns2.vercel-dns.com` yapın (ya da `@` A `76.76.21.21`, `www` CNAME `cname.vercel-dns.com`).
2. **iyzico üye işyeri başvurusu** (merchant.iyzipay.com): şirket/şahıs evrakları, IBAN, web sitesi adresi. Sitede mesafeli satış, gizlilik/KVKK, iade ve teslimat sayfaları, gerçek şirket bilgileri ve iletişim bulunmalıdır (hazır: `/mesafeli-satis-sozlesmesi`, `/gizlilik-ve-kvkk`, `/iade-ve-iptal`, `/teslimat`; bilgiler `COMPANY_*` değişkenlerinden).
3. Onaydan sonra panelden **API Key** ve **Secret Key** alın; Vercel › Settings › Environment Variables (Production): `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL=https://api.iyzipay.com`, `NEXT_PUBLIC_SITE_URL=https://www.maxycell.com.tr`, `COMPANY_*`. `IYZICO_SIMULATE` tanımlı **olmamalı**.
4. Yeniden dağıtın ve `/api/health` içinde `card: "onsite"`, `iyzico.environment: "production"` görün. 3D Secure dönüş adresi otomatik: `https://www.maxycell.com.tr/api/payments/iyzico/3ds-callback`.
5. Önce sandbox: `sandbox-merchant.iyzipay.com`'da anahtar alıp `IYZICO_BASE_URL=https://sandbox-api.iyzipay.com` ile Preview ortamında deneyin (alan adı gerekmez).

## Kredi kartı: sitede kart formu + 3D Secure (iyzico)

Ödeme adımında "Kredi / Banka Kartı" seçilince yazdıkça güncellenen kart önizlemesi (`src/components/checkout/CardPreview.tsx`) ve form açılır; CVV alanına geçince kart arka yüzüne döner. Akış:

| Mod | Koşul | Davranış |
| --- | --- | --- |
| `onsite` | `IYZICO_API_KEY` + `IYZICO_SECRET_KEY` | Kart bilgisi TLS ile `/api/payments/iyzico/card`'a gelir, iyzico 3DS başlatılır, banka sayfası açılır, `/api/payments/iyzico/3ds-callback` ödemeyi tamamlar ve siparişi ödendi işaretler. Kart verisi saklanmaz, loglara maskeli düşer. |
| `simulate` | anahtar yok ve **açıkça** `IYZICO_SIMULATE=1` | Form açık, Luhn/son kullanma/CVV doğrulanır; buton "TEST Öde", sipariş onayında "TEST ÖDEMESİ" etiketi. Üretimde asla açmayın. |
| `redirect` | anahtar yok, uzak mağazada iyzico var | Mağazanın barındırılan ödeme sayfasına yönlendirme (form yok). Mağaza ödeme sayfası vermezse sipariş "tahsil edilmedi" hatasıyla durur; kart siparişi hiçbir zaman doğrulanmadan "ödendi" görünmez. |
| `off` | hiçbiri | Seçenek "Yakında". |

Üretimde kendi iyzico anahtarlarınızı girdiğiniz an sitede kart formu aktif olur.

## (Eski) iyzico Checkout Form yönlendirmesi

1. https://sandbox-merchant.iyzipay.com (test) ya da https://merchant.iyzipay.com (canlı) hesabından API anahtarı alın.
2. `.env.local`: `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL` (sandbox: `https://sandbox-api.iyzipay.com`, canlı: `https://api.iyzipay.com`).
3. Anahtar yoksa ödeme adımında "Kredi / Banka Kartı" seçeneği **Yakında** etiketiyle pasif görünür.

Akış: `/api/payments/iyzico/init` → bekleyen sipariş + iyzico ödeme sayfası URL'si → müşteri iyzico'da 3D Secure ile öder → iyzico `/api/payments/iyzico/callback` adresine `token` gönderir → sonuç doğrulanır, sipariş `processing` + ödendi olarak işaretlenir → `/siparis/[id]`. Taksit: 1-2-3-6 (iyzico panelinden değiştirilebilir). PayTR istenirse aynı iki uç nokta PayTR iframe API'siyle değiştirilir.

## Yayın: Vercel + maxycell.com.tr

Proje Vercel'de **maxycell** adıyla bağlı (`.vercel/project.json`, git'e girmez). Üretim ortam değişkenleri:

| Değişken | Üretim değeri | Not |
| --- | --- | --- |
| `WOO_URL` | *(Sensitive)* mağaza adresi | Katalog fiyat/stok ve siparişler bu mağazanın Store API'si üzerinden (anahtarsız) |
| `ORDER_COOKIE_SECRET` | *(Sensitive)* | Sipariş onay çerezini imzalar; canlıda zorunlu |
| `HEALTH_TOKEN` | *(Sensitive)* | `/api/health` ayrıntı raporu; `npm run health` |
| `NEXT_PUBLIC_SITE_URL` | `https://www.maxycell.com.tr` | canonical, sitemap, iyzico callback |
| `NEXT_PUBLIC_SHIPPING_FEE` | `120` | mağazanın kargo tarifesi (DHL / Hepsijet) |
| `NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD` | `0` | ücretsiz kargo kapalı |
| `NEXT_PUBLIC_COD_FEE` | `0` | mağaza kapıda ödeme bedeli almıyor |

Dağıtım: GitHub entegrasyonu bağlı; `main`'e her push üretime dağıtılır, PR'lar önizleme alır. `npx vercel deploy --prod` yalnızca acil durumda (iki paralel dağıtım oluşturmamak için push'u tercih edin). Canlı adres: **https://maxycell.vercel.app** → kanonik host `www.maxycell.com.tr` (kök alan adı www'ye 308 ile yönlenir).

Bilinen bir Vercel hatası ve çözümü: GitHub'dan tetiklenen bir build, önceki dağıtımın önbelleğini geri yükleyip `next/font/google` için `Can't resolve '@vercel/turbopack-next/internal/font/google/font'` hatası vermişti (yeni bir yazı tipi eklendiğinde Turbopack önbelleği bayatlıyor). Yazı tipleri yerel dosyaya alındığı için bu yol artık kullanılmıyor; tekrarlarsa Vercel › Settings › Environment Variables'a `VERCEL_FORCE_NO_BUILD_CACHE=1` ekleyin.

### DNS (Veridyen paneli) — yapılması gereken tek adım

`maxycell.com.tr` ve `www.maxycell.com.tr` Vercel projesine eklendi; alan adının DNS'i Veridyen'de (`ns1/ns2.veridyen.com`). İki seçenekten biri:

| Seçenek | Kayıt |
| --- | --- |
| **A · Kayıt ekle (önerilen, WordPress/e-posta etkilenmez)** | `@` → **A** `76.76.21.21` ve `www` → **CNAME** `cname.vercel-dns.com` |
| B · Nameserver değiştir | `ns1.vercel-dns.com`, `ns2.vercel-dns.com` (tüm DNS Vercel'e geçer) |

Kayıtlar girildikten 5-30 dk sonra Vercel SSL sertifikasını otomatik verir; doğrulama için `npx vercel domains inspect maxycell.com.tr`.

### Store API notu

Bazı barındırıcılar anonim `GET /wc/store/v1/cart` yanıtını (sepet token'ı dahil) önbelleğe alır; bu durumda tüm ziyaretçiler aynı sepeti paylaşır. İstemci bu yüzden oturumu her zaman önbelleğe alınamayan bir POST ile başlatır, sepet içeriğini doğrular ve uyuşmazlıkta sepeti temizleyip yeniden kurar.

Siparişleri kendi WordPress'inize taşımak için yalnızca `WOO_URL`'i değiştirin; REST anahtarı eklerseniz sipariş yazımı `wc/v3`'e geçer.

## Test

```bash
npm run typecheck     # uygulama + test tipleri
npm run test:unit     # vitest: katalog, doğrulama, kargo kuralları, WooCommerce eşleştirme
npm run test:e2e      # Playwright (masaüstü + mobil): üretim build'i üzerinde vitrin, sepet, ödeme, API
```

GitHub Actions (`.github/workflows/ci.yml`) her push'ta lint → typecheck → unit → e2e çalıştırır.

## Canlı durum (12 Ekim 2026)

- **https://maxycell.vercel.app** yayında; `maxycell.com.tr` + `www` projeye bağlı, DNS kaydı bekliyor (yukarıdaki tablo).
- Katalog, fiyat ve stok **ortak mağaza**'dan canlı okunuyor. Orada bulunmayan 5 model (AG13, AG10, AG12, AG9, CR1632) ve stokta olmayan 2 model (CR2450, LR1) sitede "Stokta yok" görünür; mağazaya eklendikleri anda otomatik satışa açılır.
- Ödeme: kapıda nakit, kapıda kart, havale ve **kredi kartı (mağazanın iyzico altyapısı üzerinden, kendi iyzico hesabınız gerekmeden)**.
- Sipariş: mağaza WooCommerce'e `created_via: store-api` olarak düşer, mağazanın sipariş e-postaları çalışır. Son adım olarak gerçek mağazada bir test siparişi verilmesi gerekir (bkz. aşağıdaki kontrol listesi).

### Canlıya alma kontrol listesi

1. Veridyen DNS: `@` A `76.76.21.21`, `www` CNAME `cname.vercel-dns.com`.
2. ortak mağaza'da bir test siparişi (havale seçeneğiyle) verip WooCommerce › Siparişler'de görün, sonra iptal edin.
3. İletişim sayfasındaki telefon / WhatsApp / e-posta.
4. İsteğe bağlı: eksik 5 modeli mağazaya ekleyin (`scripts/sync-woocommerce.mjs` REST anahtarıyla bunu yapar).

## Yer tutucular (canlıya almadan önce)

- Fiyatlar 12 Ekim 2026'da **ortak mağaza**'daki Maxycell listesinden alındı (`src/data/products.ts`); AG13/AG10/AG12/AG9/CR1632 orada olmadığı için seriye göre konumlandırıldı. WooCommerce bağlanınca canlı fiyat bunları ezer.
- `src/app/iletisim/page.tsx` telefon/WhatsApp/e-posta.
- Kargo ücreti, ücretsiz kargo eşiği ve kapıda ödeme bedeli `src/lib/shipping.ts`.
