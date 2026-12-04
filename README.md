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

Sayfa **koyu açılır, kaydırdıkça beyaza döner** ve lacivert bir altbilgiyle kapanır. Kişilik harekette; her sahne `motion/react` ile **tek bir kaydırma ilerlemesine** (`useScroll`) bağlı transform/opacity değerleriyle çalışır (`src/components/home/`):

| Sahne | Dosya | Kaydırdıkça ne olur |
| --- | --- | --- |
| 0 · Açılış | `IntroLoader.tsx` | İlk ziyarette 2,7 sn: yedi pil kutusu yükselir, yığılır, dikey bir sütuna açılır; yanlarda "Küçük hücre / Büyük güç" döner. **Geç** düğmesi ve Esc ile atlanır |
| 1 · Hero | `ScrollHero.tsx` | 240vh sabitlenmiş sahne. Koyu başlar (beyaz başlık, arkadan aydınlanmış blister); aşağıdan yükselen **açık bir kemer** sayfayı beyaza çevirir, başlık satırları iki yana açılır, blister büyür, zemin lityum mavisine yıkanır |
| 2 · Aileler | `FamilyChapters.tsx` | 420vh tek sahne: zemin mavi → kırmızı → yeşil, başlık, açıklama, model çipleri ve ürün görseli bölümler arasında değişir |
| 3 · Seçilmiş modeller | `FeaturedRail.tsx` | Masaüstünde dikey kaydırma yatay şeridi sürer; telefonda yerel snap kaydırıcı |
| 4 · Manifesto | `Manifesto.tsx` | Cümlenin kelimeleri tek tek yanar |
| 5 · Rakamlar | `Stats.tsx` | Çizgiler çizilir, sayılar sayar |
| 6 · Güven | `TrustPromise.tsx` | Yeşil panel: "Ödemeniz bankanızda onaylanır." Kart görseli kaydırdıkça dikleşir, dört söz sırayla gelir |
| 7 · Mağaza geçişi | `ShopCta.tsx` | Lacivert panel iç boşluklu karttan tam genişliğe açılır |
| 8 · Privé | `Membership.tsx` | Davet formu |
| Altbilgi | `Footer.tsx` | Lacivert; gerçek bağlantılar, altta **halftone noktalarla** basılmış dev "maxycell" yazısı ve üç pil paketi. İmleç noktaları iter (yeşile döner), tıklama dalga yollar |

**Siyahtan beyaza geçiş** tek renk animasyonu değil, iki katman ve bir `clip-path`'tir: yazı rengi kemerin kenarından geçtiği anda döner, böylece hiçbir harf gri ara tonlardan geçip okunmaz hale gelmez. Başlık ve paragraf iki katmanda da aynı noktada durur; gerçek düğmeler en üstte tek kopyadır. Üst menü `html[data-tone="dark"|"light"]` ile beyazdan koyuya döner (`globals.css`).

**Açılış animasyonu kuralları** (`src/lib/intro.ts`): yalnızca ana sayfada ve tarayıcı oturumu başına bir kez oynar; azaltılmış hareket tercihi olanlarda, otomasyonda (`navigator.webdriver`) ve `?intro=0` ile hiç oynamaz; `?intro=1` zorlar. Katman CSS ile gizlidir, `<head>` içindeki küçük komut dosyası yalnızca gerektiğinde açar; geri dönen ziyaretçi için ek bir görsel ya da kod yüklenmez. Komut dosyası yüklenmese bile 7 sn sonra kilit kalkar.

**Altbilgideki noktalı yazı** (`src/components/ui/halftone-wordmark.tsx`) altbilgiye 700 px yaklaşınca ayrı bir parça olarak yüklenir ve çizilir, ilk açılışı ağırlaştırmaz. Renkler `HalftoneSlot.tsx` içinde: lacivert zemin, mavi-beyaz noktalar, itilince yeşil.

Azaltılmış hareket tercihi olanlarda sahneler sabit, açık renkli bir düzene döner.

Yerelde derlerken CSS değişikliği görünmüyorsa Turbopack önbelleğini silin: `rm -rf .next/cache/turbopack` (Vercel ve CI temiz derler, orada gerekmez).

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
- Sahte kart ödemesi (`IYZICO_SIMULATE`) yalnızca yerelde/CI'da çalışır; canlı sitede (gerçek alan adı için derlenmiş üretim sürümü ya da Vercel production) uygulama bu değişkeni yok sayar.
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
| Gizli değerler barındırıcının ortam değişkeni ekranına girilir | cPanel Node.js ekranı ya da Vercel. Koda, depoya, zip paketine girmez. |
| Gerçek değer dosyaya, sohbete, issue'ya yazılmaz | `.env.local` git'e girmez; `.env.example` yalnızca boş şablon içerir. |
| Anahtar sızdıysa **hemen yenile** | Git geçmişinden silmek yetmez; iyzico/WooCommerce panelinden anahtarı iptal edip yenisini girin. |

Gizli değişkenler: `ORDER_COOKIE_SECRET` (canlıda zorunlu), `HEALTH_TOKEN`, `WOO_URL`, `WOO_CONSUMER_KEY/SECRET`, `IYZICO_API_KEY/SECRET_KEY`, `MEMBERSHIP_WEBHOOK_URL`, sipariş ekranı için `ADMIN_USERS`, `ADMIN_SESSION_SECRET`, `WOO_ADMIN_KEY/SECRET`, `WOO_ADMIN_WRITE`, Sentos için `SENTOS_URL`, `SENTOS_API_KEY/SECRET`, `SENTOS_ORDER_PUSH` ([docs/sentos.md](docs/sentos.md)). Yeni bir değer üretmek: `openssl rand -hex 32`.

### Sipariş ekranı (/yonetim)

Mağaza sahibi için mağaza görünümünden ayrı yönetim paneli: `/yonetim` (Özet), `/yonetim/siparisler` (liste, süzgeç, durum değiştirme), `/yonetim/fiyat`. `ADMIN_USERS` boşken yoktur (404).
Hesap: `npm run admin:sifre` → çıkan satır + `ADMIN_SESSION_SECRET` ayar dosyasına. Siparişler sitenin kendi kaydından (`DATA_DIR/admin-orders.jsonl`,
365 gün) gelir; güncel durum ve butonlar için yalnızca bu ekrana ait `WOO_ADMIN_KEY/SECRET` (ödeme akışını değiştirmez). Kurulum ve butonlar: [docs/yonetim.md](docs/yonetim.md).

## Veritabanı gerekir mi?

**Şu an hayır.** Veri zaten kalıcı yerlerde duruyor:

| Veri | Nerede | Not |
| --- | --- | --- |
| Ürün, fiyat, stok | Mağazanın WooCommerce veritabanı | Siteye canlı okunur |
| Siparişler, müşteri | Aynı WooCommerce veritabanı | Mağaza panelinde, e-postaları oradan gider |
| Kart verisi | Hiçbir yerde | iyzico alır; sitede saklanmaz, loglanmaz |
| Sepet | Müşterinin tarayıcısı (`localStorage`) | Sunucuda tutulmaz |

Tek gerçek boşluk **Privé davet kayıtları**: serverless ortamlarda (Vercel) dosya sistemi kalıcı değildir; cPanel'de kalıcıdır ama güncellemede silinmemesi için `DATA_DIR` uygulama klasörünün dışına verilmelidir. En hızlı çözüm veritabanı değil, `MEMBERSHIP_WEBHOOK_URL` (Google Sheets/Apps Script, Zapier, Make). Veritabanı **şu durumlarda** eklenir: üyelik/hesap/sipariş geçmişi sayfaları, küresel hız sınırı, kendi sipariş kaydınız (mağazadan bağımsız), stok rezervasyonu. O zaman Vercel Marketplace'ten Neon (Postgres) ya da Upstash (Redis) bağlanır; `DATABASE_URL`/`UPSTASH_*` değişkenleri `src/lib/env.ts`'e eklenir.

## Yapı

| Yol | Açıklama |
| --- | --- |
| `src/data/products.ts` | Katalog: 25 model (her model 1–5 kart: CR kartta 6, AG kartta 12, 23A/27A/LR1/4LR44 kartta 5 adet) ve 2 karışık set; SKU, fiyat, eşdeğer kodlar, teknik özellikler, kullanım alanları, elle yazılan mağaza kimlikleri (`WOO_ID_OVERRIDES`) |
| `src/data/categories.ts` | 3 kategori: Lityum CR, Alkalin AG, Özel Boy |
| `src/lib/woocommerce.ts` | WooCommerce `wc/v3` istemcisi (ürün okuma, sipariş oluşturma) ve mağaza ürünlerini site SKU'larına bağlama (`bindCatalog`) |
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

Uzak mağazadaki ürünler site SKU'larına (`MXC-<MODEL>-<ADET>`) şu sırayla bağlanır (`src/lib/woocommerce.ts`, `bindCatalog`):

1. **Elle yazılan kimlik** (`WOO_ID_OVERRIDES`, `src/data/products.ts`): her zaman kazanır.
2. **Mağaza SKU'su**: site SKU'sunun aynısı ya da mağazanın kendi düzeni `KD-MAXY-<MODEL>-<ADET>` (büyük/küçük harf fark etmez; ör. `KD-MAXY-CR2450-12` → `MXC-CR2450-12`, `KD-MAXY-23A-10` → `MXC-23A-10`). Sentos panelinden bu SKU ile açılan yeni paket, kodda hiçbir değişiklik gerekmeden en geç bir dakikada sitede satışa açılır.
3. **Başlık** (yalnızca tek kartlar): ürün adındaki model kodu ve adet (ör. "Maxycell CR2032 … – 6 Adet").

Çoklu kart paketleri (2–5 kart) başlıktan asla bağlanmaz. Güvenlik kuralları: bir mağaza ürünü iki site SKU'suna bağlanamaz; `KD-MAXY` SKU'lu bir ürünün başlığı başka bir adet ya da kart sayısı söylüyorsa (SKU `…-12`, başlık "18'li (3 Kart)") ürün **bağlanmaz**; aynı site SKU'sunu iki mağaza ürünü gösteriyorsa elle yazılan kimlik, o yoksa en küçük mağaza kimliği bağlanır. Bağlanmayan her şey sitede "Yakında" görünür.

`npm run health` raporunda `catalog` altında izlenir: `unmatchedStoreProducts` (hiçbir site SKU'suna bağlanmamış mağaza Maxycell ürünleri: kimlik, SKU, başlık; mağazaya yeni eklenen ve sitenin tanımadığı ürün burada görünür), `storeSkuIssues` (`KD-MAXY` SKU'su olduğu hâlde bağlanmayanlar: `title_contradicts`, `override`, `duplicate`), `packs.boundByStoreSku`, `packs.missing`, `packs.conflicts`. Aynı bulgular sunucu günlüğüne `[catalog]` satırlarıyla yazılır.

### Kurulum

1. WordPress'e WooCommerce kurun; **Ayarlar › Ödemeler**'de *Kapıda Ödeme (cod)* ve *Banka Havalesi (bacs)* yöntemlerini etkinleştirin.
2. **Ayarlar › Gelişmiş › REST API**'den *Okuma/Yazma* yetkili anahtar üretin (HTTPS zorunlu).
3. `.env.local` içine `WOO_URL`, `WOO_CONSUMER_KEY`, `WOO_CONSUMER_SECRET` yazın.
4. Vitrini yayınlayın (görseller `NEXT_PUBLIC_SITE_URL/products/...` adresinden okunur), ardından:

   ```bash
   node scripts/sync-woocommerce.mjs --dry-run   # önizleme
   node scripts/sync-woocommerce.mjs             # kategorileri ve katalogdaki ürünleri (2'şer görselle) oluştur/güncelle
   ```

Fiyat ve stok 60 saniyelik önbellekle WooCommerce'den okunur (`STORE_REVALIDATE_SECONDS`, `src/lib/woocommerce.ts`): mağazada değişen fiyat en geç bir dakikada sitede görünür. Mağaza kısa süre cevap vermezse son geçerli cevap kullanılmaya devam eder. WooCommerce'in kendi sipariş e-postaları çalışır.

### WordPress nerede barınmalı?

Önerilen kurulum: **Next.js vitrini `www.maxycell.com.tr`'de (Veridyen NodeJS Hosting), WordPress + WooCommerce `panel.maxycell.com.tr` alt alanında** (mevcut WordPress barındırıcınız). İki sistem yalnızca REST API üzerinden konuşur; WordPress'in temasının görünmesine gerek yoktur. Alternatif olarak mevcut **ortak mağaza** WooCommerce'i doğrudan arka uç olarak kullanılabilir (Store API eşleşmesi test edildi; sipariş için o sitenin REST anahtarı gerekir).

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

## Alan adı: durum ve bağlama

**Durum**: `maxycell.com.tr` Veridyen'de kayıtlı (24 Nis 2026, 23 Nis 2031'e kadar, transfer kilidi açık); nameserver'lar `ns1/ns2.veridyen.com`. Yeniden satın almaya gerek yok. Kanonik adres **www**; kök adres kodda 308 ile www'ye yönlenir.

**Veridyen NodeJS Hosting kullanıyorsanız** (önerilen yol): alan adını hosting paketinin ana alan adı olarak tanımlayın. Nameserver zaten Veridyen'de olduğu için DNS kayıtlarını hosting kendisi ayarlar, elle kayıt girmeniz gerekmez. Adım adım: [docs/veridyen-kurulum.md](docs/veridyen-kurulum.md).

**Başka bir yerde barındırırsanız**: Veridyen DNS Yönetimi'nde `@` ve `www` için o sunucunun IP'sine **A** kaydı (ya da barındırıcının verdiği CNAME) girin; MX gibi e-posta kayıtlarına dokunmayın. Vercel için: `@` A `76.76.21.21`, `www` CNAME `cname.vercel-dns.com`.

**Doğrulama**: `npm run domain:check` DNS kayıtlarını, iki adresin HTTPS yanıtını, kök→www yönlendirmesini ve sağlık raporunu (`HEALTH_TOKEN` varsa ayrıntılı) tek ekranda gösterir.

**Alan adı bağlanınca otomatik çalışanlar**: canonical/sitemap/robots adresleri (`NEXT_PUBLIC_SITE_URL`), iyzico 3D Secure dönüşü (`https://www.maxycell.com.tr/api/payments/iyzico/3ds-callback`), güvenlik başlıkları (HSTS). `info@maxycell.com.tr` gibi e-posta kutuları için ayrıca bir e-posta sağlayıcısının MX kayıtları gerekir (Veridyen Mail Hosting, Google Workspace, Zoho vb.).

## Canlıya alma: ödeme ve alan adı

Kontrol: `npm run health -- https://www.maxycell.com.tr` (jeton `.env.production.local` içinden okunur). Herkese açık `/api/health` yalnızca `{"ok":true}` döner; ayrıntılı rapor `HEALTH_TOKEN` ister ve değer içermez.

1. **Barındırma ve alan adı**: [docs/veridyen-kurulum.md](docs/veridyen-kurulum.md).
2. **iyzico üye işyeri başvurusu** (merchant.iyzipay.com): şirket/şahıs evrakları, IBAN, web sitesi adresi. Sitede mesafeli satış, gizlilik/KVKK, iade ve teslimat sayfaları, gerçek şirket bilgileri ve iletişim bulunmalıdır (hazır: `/mesafeli-satis-sozlesmesi`, `/gizlilik-ve-kvkk`, `/iade-ve-iptal`, `/teslimat`; bilgiler `COMPANY_*` değişkenlerinden).
3. Onaydan sonra panelden **API Key** ve **Secret Key** alın. `.env.production.local` dosyasına `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL=https://api.iyzipay.com` ve mağazanın REST anahtarlarını (`WOO_CONSUMER_KEY/SECRET`) ekleyin; şirket bilgileri için `COMPANY_*` değerlerini de girin. `IYZICO_SIMULATE` tanımlı **olmamalı**. `npm run package:cpanel` çalıştırın ve `dist/RUNTIME-ENV.txt` içeriğini cPanel'e girin.
4. Uygulamayı Restart edin ve `npm run health -- https://www.maxycell.com.tr` raporunda `card: "onsite"`, `iyzico.environment: "production"` görün. 3D Secure dönüş adresi otomatik: `https://www.maxycell.com.tr/api/payments/iyzico/3ds-callback`.
5. Önce sandbox: `sandbox-merchant.iyzipay.com`'da anahtar alıp `IYZICO_BASE_URL=https://sandbox-api.iyzipay.com` ile yerelde (`npm run dev`) deneyin; alan adı gerekmez.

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

## Yayın: iki yol (Veridyen)

| Yol | Ne zaman | Rehber |
| --- | --- | --- |
| **A · Veridyen NodeJS Hosting** (cPanel) | En ucuz, bakım yok; Node 22, dışarı HTTPS ve `app.js` başlangıç dosyası teyit edilmeli | [docs/veridyen-kurulum.md](docs/veridyen-kurulum.md) |
| **B · Docker (Bulut Sunucu / VPS)** | Tam kontrol, otomatik HTTPS (Caddy), gerçek ziyaretçi IP'si | [docs/sunucu-docker.md](docs/sunucu-docker.md) |

Alan adında Veridyen'in **yapım aşaması sayfası** açıkken `@` ve `www` A kayıtları düzenlenmemeli; önce o sayfa kapatılır. Docker kurulumu: sunucuda
`git clone`, `.env.production.local` kopyalama ve `docker compose up -d --build`.

### Yol A: Veridyen NodeJS Hosting (cPanel paketi)

Site bir Node.js sunucusu olarak çalışır. `npm run package:cpanel` tek komutla yükleme paketini üretir:

| Çıktı | Açıklama |
| --- | --- |
| `dist/maxycell-cpanel.zip` | `app.js` (Passenger başlangıç dosyası) + `runtime/` (Next.js standalone sunucu, bağımlılıklar, Linux `sharp` ikilileri). Gizli bilgi içermez. |
| `dist/RUNTIME-ENV.txt` | cPanel Node.js ekranına girilecek gizli ortam değişkenleri. Zip'in dışındadır. |

Tam kurulum, güncelleme ve sorun giderme: **[docs/veridyen-kurulum.md](docs/veridyen-kurulum.md)**.

Ayarların nereden okunduğu:

| Değişken | Ne zaman okunur | Nerede tutulur |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SHIPPING_FEE`, `NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD`, `NEXT_PUBLIC_COD_FEE` | Derleme (koda gömülür) | `deploy/production.env` (herkese açık değerler) |
| `COMPANY_*` | Derleme (yasal sayfalar statik üretilir) | `.env.production.local` ya da kabuk |
| `WOO_URL` | Derleme + çalışma (fiyat/stok) | `.env.production.local`, cPanel ortam değişkeni |
| `ORDER_COOKIE_SECRET`, `HEALTH_TOKEN`, `WOO_CONSUMER_*`, `IYZICO_*`, `MEMBERSHIP_WEBHOOK_URL`, `DATA_DIR` | Çalışma | `.env.production.local` → `RUNTIME-ENV.txt` → cPanel |
| `ADMIN_USERS`, `ADMIN_SESSION_SECRET`, `WOO_ADMIN_*`, `SENTOS_*` | Yalnızca çalışma (derlemeye verilmez) | `maxycell-ayarlar.env` (hostta, docs/yonetim.md) |

`.env.production.local` git'e girmez. Canlıya hazırlık doğrulaması: `npm run env:check -- --prod`.

Yerelde paketin aynısını denemek: `NEXT_PUBLIC_SITE_URL=http://localhost:3140 npm run package:cpanel -- --test-build`, sonra `PORT=3140 node dist/cpanel/app.js`.

**Vercel'e dönmek isterseniz**: proje 14 Ekim 2026'da silindi. GitHub deposunu Vercel'e yeniden içe aktarın, ortam değişkenlerini girin ve DNS'te `@` A `76.76.21.21`, `www` CNAME `cname.vercel-dns.com` kayıtlarını kullanın. Kod değişikliği gerekmez (`BUILD_STANDALONE` yalnızca paketleme sırasında açılır).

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

## Canlı durum (14 Ekim 2026)

- Vercel projesi silindi; kod GitHub'da (`main`). Yayın, Veridyen NodeJS Hosting üzerine yapılacak: paket hazır ve Linux'ta test edildi, kurulum adımları [docs/veridyen-kurulum.md](docs/veridyen-kurulum.md) içinde.
- Katalog, fiyat ve stok **ortak mağaza**'dan canlı okunuyor. Orada bulunmayan 5 model (AG13, AG10, AG12, AG9, CR1632) ve stokta olmayan 2 model (CR2450, LR1) sitede "Stokta yok" görünür; mağazaya eklendikleri anda otomatik satışa açılır.
- Ödeme: kapıda nakit, kapıda kart, havale ve **kredi kartı (mağazanın iyzico altyapısı üzerinden, kendi iyzico hesabınız gerekmeden)**.
- Sipariş: mağaza WooCommerce'e `created_via: store-api` olarak düşer, mağazanın sipariş e-postaları çalışır. Son adım olarak gerçek mağazada bir test siparişi verilmesi gerekir (bkz. aşağıdaki kontrol listesi).

### Canlıya alma kontrol listesi

1. Veridyen NodeJS Hosting paketi al, desteğe 3 soruyu sor (Node 22, dışarı HTTPS, `app.js` başlangıç dosyası); alan adını pakete bağla.
2. Paketi yükle, ortam değişkenlerini gir, SSL'i aç ([docs/veridyen-kurulum.md](docs/veridyen-kurulum.md)).
3. Sitede bir kapıda ödeme test siparişi ver; mağazanın WooCommerce › Siparişler ekranında görün, sonra iptal edin.
4. `COMPANY_*` değerlerini gir ve paketi yeniden üret (yasal sayfalardaki yer tutucular kalkar). İletişim sayfasındaki telefon / WhatsApp / e-posta.
5. İsteğe bağlı: eksik 5 modeli mağazaya ekleyin (`scripts/sync-woocommerce.mjs` REST anahtarıyla bunu yapar); `MEMBERSHIP_WEBHOOK_URL` ya da `DATA_DIR`.

## Yer tutucular (canlıya almadan önce)

- Fiyatlar 12 Ekim 2026'da **ortak mağaza**'daki Maxycell listesinden alındı (`src/data/products.ts`); AG13/AG10/AG12/AG9/CR1632 orada olmadığı için seriye göre konumlandırıldı. WooCommerce bağlanınca canlı fiyat bunları ezer.
- `src/app/iletisim/page.tsx` telefon/WhatsApp/e-posta.
- Kargo ücreti, ücretsiz kargo eşiği ve kapıda ödeme bedeli `src/lib/shipping.ts`.
