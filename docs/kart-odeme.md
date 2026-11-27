# Kartla ödeme: iyzico'nun güvenli sayfası (adım adım)

Bu rehber, sitede kartla ödemeyi **önce deneme (sandbox) ortamında**, sonra **canlıda** açmanız için hazırlandı. Anahtarları sohbete, e-postaya
veya git'e yazmayın; yalnızca sunucudaki ayar dosyasına koyun.

## 0. Kartla ödeme nasıl çalışır (özet)

| Mod | Ne zaman | Müşteri ne görür | Sınır |
| --- | --- | --- | --- |
| `hosted` (önerilen) | iyzico anahtarları + WooCommerce REST anahtarları tanımlıysa | Ödemeyi **iyzico'nun** sayfasında yapar, sonra **Maxycell**'deki sipariş sayfasına döner | Yok: her sepet, her adet |
| mağaza yönlendirmesi | iyzico anahtarı yoksa (varsayılan) | Mağazanın kendi ödeme sayfasına gider, onay orada | Tutar iyzico panelinden elle kontrol edilir (bkz. [magaza-kart.md](magaza-kart.md)) |

Hangi modda olduğunuzu `npm run health -- https://www.maxycell.com.tr` raporundaki `card` satırı söyler.

`hosted` modda kart bilgisi bu siteye hiç gelmez (iyzico'nun sayfasında girilir). Akış:

1. Müşteri "Kredi / Banka Kartı"nı seçip ödemeye geçer. Sitemiz WooCommerce'te **"ödeme bekliyor"** (pending) bir sipariş açar, tutarı mağazanın
   hesapladığı toplamla karşılaştırır, iyzico'dan ödeme sayfası ister.
2. Müşteri iyzico'nun sayfasında öder (bankanın 3D Secure ekranı dahil) ve siteye döner.
3. Sitemiz sonucu **iyzico'ya sunucudan sorar** (müşterinin tarayıcısındaki hiçbir bilgiye güvenmez). Tutar, para birimi (TRY) ve sipariş
   numarası siparişle birebir uyuşuyorsa sipariş **"Hazırlanıyor" + ödendi** olur.
4. Müşteri ödedikten sonra sekmeyi kapatırsa ya da siteye dönemezse, **uzlaştırma görevi** (bölüm 5) 10 dakikada bir siparişi kendisi kapatır.

Sipariş sayfası ve WooCommerce'teki durumlar:

| Durum | Müşteri ne görür | WooCommerce'te |
| --- | --- | --- |
| Ödeme başarılı | "Siparişiniz alındı" | Hazırlanıyor, ödendi; sipariş notunda iyzico `paymentId` ve tutar |
| Ödeme reddedildi | Ödeme adımına geri döner, "başka kart deneyin" | Başarısız; neden **özel sipariş notu** olarak yazılır (müşteri notuna dokunulmaz) |
| Ödeme alındı ama mağaza güncellenemedi | "Ödemeniz alındı, siparişiniz işleniyor. Tekrar ödeme yapmayın." | Beklemede + `_iyzico_review=store` + not; uzlaştırma kapatır |
| iyzico risk incelemesi sürüyor (`fraudStatus 0`) | "Ödemeniz inceleniyor" | **Askıda** (on-hold) + not "göndermeyin"; iyzico onaylayınca uzlaştırma serbest bırakır, reddederse Başarısız |
| Tutar/para birimi uyuşmuyor | "Ödemeniz inceleniyor" | **Askıda** + not; iyzico panelinden elle kontrol edin (otomatik serbest bırakılmaz) |
| Ödeme sayfası hiç açılmadı | Hata mesajı (iyzico'nun kendi metni gösterilmez) | **İptal** + not; ödeme alınmadı |
| Müşteri ödeme sayfasını terk etti | - | 1 saat sonra uzlaştırma siparişi **iptal** eder (stok serbest kalır) |

Aynı sepeti 10 dakika içinde tekrar gönderen müşteri yeni sipariş açmaz; aynı bekleyen siparişin ödeme sayfasına yönlenir.

## 1. iyzico ile ikinci site yolunu netleştirin (anahtardan önce)

iyzico'nun yayınlanmış bilgileri ile size söylenenler çelişiyor; **hangisinin geçerli olduğu doğrulanmadı**:

- iyzico SSS: üyelik sözleşmedeki alan adına bağlıdır, ikinci bir e-ticaret sitesi için **farklı bir e-posta ile yeni başvuru** gerekir.
- Size söylenen: mevcut hesaba ek site eklenebilir.

Yanlış yolda anahtarlar çalışmaz ya da para beklemediğiniz hesaba yatar. Para, **anahtarların ait olduğu üye iş yeri hesabına** yatar.

1. iyzico'yu arayın (+90 216 599 01 00) ya da panelden destek talebi açın (konu: Entegrasyon / Başvuru).
2. Şunları **yazılı** cevaplatın ve cevabı saklayın: (a) www.maxycell.com.tr mevcut hesaba ek alan adı olarak mı eklenecek, yoksa farklı e-posta ile
   yeni başvuru mu? (b) Aynı şirket (aynı vergi no) ikinci üyelik açabilir mi? (c) Para hangi hesaba/IBAN'a yatacak? (d) Canlı anahtar gelmeden
   "entegrasyon mevcut" sayılır mı? (e) Bu iş modelinde 3D Secure zorunlu mu? (f) İstekte sabit kimlik numarası (`11111111111`) kabul ediliyor mu,
   yoksa hangi değer gönderilmeli? (g) Taksit ve troy/Amex bu hesapta açık mı? (h) İsteklerde `forceThreeDS` gönderilmeli mi? (i) Sonuç sorgusundaki imza
   (`X-IYZ-SIGNATURE-V3`) hesabınızda açılabilir mi?
3. Cevap gelene kadar mağazanın **mevcut canlı** iyzico anahtarlarını maxycell.com.tr'ye **koymayın**.
4. iyzico paneldeki **bildirim (webhook) adresini değiştirmeyin**: büyük olasılıkla mağazanın kendi iyzico eklentisine aittir. Bu site webhook'a
   dayanmaz; onun yerine uzlaştırma görevi (bölüm 5) vardır.

## 2. Anahtarlar: hangisi, nereden, nereye

| Değişken | Nereden | Not |
| --- | --- | --- |
| `IYZICO_API_KEY`, `IYZICO_SECRET_KEY` | iyzico üye iş yeri paneli: **Ayarlar > Firma Ayarları > API Anahtarları** (iyzico dokümanında: *Settings > Merchant Settings > API Keys*) | **Sandbox** hesabın anahtarı `sandbox-` ile başlar; canlı anahtar sandbox'tan tamamen farklıdır |
| `IYZICO_BASE_URL` | Sabit | Deneme: `https://sandbox-api.iyzipay.com` · Canlı: `https://api.iyzipay.com` |
| `WOO_URL`, `WOO_CONSUMER_KEY`, `WOO_CONSUMER_SECRET` | WordPress > **WooCommerce > Ayarlar > Gelişmiş > REST API > Anahtar ekle** (açıklama `maxycell-site`, izin **Okuma/Yazma**) | `ck_...` ve `cs_...` ekranda bir kez görünür. Bunlar yoksa kart **kapalı kalır** (ödeme alınıp mağazada işaretlenemeyecek sipariş açılmasın diye) |
| `ORDER_COOKIE_SECRET` | `openssl rand -base64 48` | Sipariş sayfası çerezini imzalar (canlıda zorunlu) |
| `RECONCILE_TOKEN` (isteğe bağlı) | `openssl rand -hex 24` | Uzlaştırma görevinin parolası. Tanımlamazsanız `HEALTH_TOKEN` kullanılır; ikisi de yoksa uç nokta **hiç yoktur** (404) |

**Nereye:** hosttaki ana klasörde duran `maxycell-ayarlar.env` dosyası (`/home/KULLANICI/maxycell-ayarlar.env`, cPanel File Manager) ve bilgisayarınızdaki
`.env.production.local` (sonraki paketlerde kaybolmasın; bkz. [veridyen-kurulum.md](veridyen-kurulum.md)). Anahtarlar çalışma anında okunur:
Node.js ekranında **Restart** yeterli, yeniden paket gerekmez.

> **UYARI: sandbox anahtarını canlı siteye koymayın.** Canlı sitede `sandbox-` anahtarı görülürse kart ödemesi **kapatılır** ve
> `npm run health` ile `env:check` **hata** verir; böylece gerçek mağazaya sahte parayla "ödenmiş" sipariş düşmez. Yalnızca iyzico incelemesi gibi
> bilinçli durumlarda `IYZICO_ALLOW_SANDBOX_ON_LIVE=1` yazılır. O zaman kart açılır ama **her** ödeme siparişi **askıda (on-hold)** kalır, notu
> "SANDBOX ÖDEME - gönderme" olur, sipariş sayfasında **TEST** rozeti görünür. Bu siparişleri **gönderme, hepsini iptal edin** ve inceleme bitince
> değişkeni silin.

## 3. Önce SANDBOX ile deneyin

1. https://sandbox-merchant.iyzipay.com/auth/register adresinde **kendiniz** bir test hesabı açın (kayıt sırasında SMS/OTP kodu her zaman `123456`).
2. Test hesabının **API Anahtarları** ekranından `sandbox-...` anahtarlarını alın.
3. Anahtarları **yerel kopyadaki** `.env.production.local` (veya `.env.local`) dosyasına yazın: `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`,
   `IYZICO_BASE_URL=https://sandbox-api.iyzipay.com`, ayrıca `WOO_*` anahtarları. Yerelde WooCommerce için [local-woocommerce.md](local-woocommerce.md)
   kullanabilirsiniz. Canlı siteye değil.
4. `npm run dev` (veya build + start) ile açın, sepete ürün atıp ödemede "Kredi / Banka Kartı"nı seçin (**cep telefonu zorunlu**, `05XX XXX XX XX`).
5. iyzico'nun sayfasında **iyzico test kartlarıyla** deneyin (güncel liste: iyzico dokümanı > *Test Kartları*; son kullanma tarihi gelecekte herhangi bir ay/yıl,
   CVC herhangi bir 3 hane, 3D Secure SMS kodu `123456`):
   - Başarılı ödeme: listedeki başarılı bir kart (ör. `5528790000000008`).
   - 3D Secure hatası: `4151111111111112`, `4131111111111117`, `4141111111111115`. Sipariş **ödendi olmamalı**, müşteriye anlamlı hata görünmeli.
   - Reddedilen kart (iyzico listesindeki hata kodlu kartlar), ödeme sayfasından **vazgeçme**, sipariş sayfasını **yenileme**.
6. Her denemede WooCommerce'te şunları kontrol edin: sipariş durumu, stok, toplam (ürün + kargo = iyzico tutarı), sipariş notları (iyzico `paymentId`),
   özel alanlar (`_iyzico_payment_id`, `_iyzico_paid_price`, `_maxycell_consent_at`, `_maxycell_consent_version`).
7. "Dönmeden kapatma" denemesi: ödeme sayfasına gelip ödeyin, **siteye dönmeden sekmeyi kapatın**; en geç 15 dakika içinde uzlaştırma (bölüm 5)
   siparişi "Hazırlanıyor" yapmalı. (Hemen denemek için bölüm 5'teki komutu elle çalıştırın; sipariş en az 5 dakikalık olmalıdır.)
8. Bitince tüm deneme siparişlerini WooCommerce > Siparişler'den **iptal edin**.

İnceleme hesabı kısa sürede çok deneme yapabilir: kart denemelerinin saatlik sınırı telefon başına 12, e-posta başına 20'dir (kapıda ödemeden ayrı).

## 4. Canlıya geçiş

1. iyzico canlı onayı/anahtarı geldiğinde (başvurudaki e-posta ve spam klasörünü izleyin) iyzico panelinde çevrimiçi sözleşmeyi onaylayın.
2. Canlı değerleri **yalnızca sunucudaki** `maxycell-ayarlar.env` dosyasına (ana klasör) yazın: `IYZICO_API_KEY=<canlı>`, `IYZICO_SECRET_KEY=<canlı>`,
   `IYZICO_BASE_URL=https://api.iyzipay.com`. (Adres sandbox kalırsa ya da anahtar `sandbox-` ise paketleme/sağlık raporu hata verir.) Mağazanın eski
   anahtarlarını kullanmayın; yalnızca iyzico'nun **maxycell.com.tr için** verdiği anahtar çiftini kullanın (bölüm 1).
3. `WOO_CONSUMER_KEY/SECRET`, `ORDER_COOKIE_SECRET`, `HEALTH_TOKEN` (ve istenirse `RECONCILE_TOKEN`) dolu olsun. **Restart**.
4. `npm run health -- https://www.maxycell.com.tr`: `card: hosted`, `orders: woocommerce`, `iyzico: production`, hata/uyarı yok olmalı.
5. Uzlaştırma görevini kurun (bölüm 5).
6. **İlk gerçek deneme:** iyzico'nun istediği "entegrasyonu tamamlayın" denemesi için **kendi kartınızla** en ucuz üründen bir sipariş verin →
   iyzico sayfasında ödeyin → Maxycell'de "kartınızdan tahsil edildi" sayfası, WooCommerce'te "Hazırlanıyor", iyzico panelinde işlem görünmeli.
   Sonra iyzico panelinden **aynı gün iptal / sonraki gün iade** edin ve siparişi İptal edildi yapın (bölüm 7).
7. Yayın öncesi son bakış: footer ve ödeme sayfasında iyzico / Visa / Mastercard logoları görünüyor mu, `http://` `https://`'e yönleniyor mu,
   yasal sayfalar son halinde mi, "Taksit" ifadesi yalnızca hesabınızda taksit açıksa duruyor mu.

## 5. Uzlaştırma görevi (cron): ödeyip dönmeyen müşteriler

Ödeme yapıp sekmeyi kapatan, interneti kesilen ya da siteye dönemeyen müşterinin siparişi "beklemede" kalırdı. Bu görev iyzico'ya sorar:
ödendiyse siparişi kapatır, reddedildiyse "başarısız" yapar, 1 saatten uzun süredir terk edilmişse **iptal eder** (stok serbest kalır). Yalnızca
**5 dakika ile 48 saat** arasındaki, bu sitenin açtığı iyzico siparişlerine bakar; kapıda ödeme / havale siparişlerine dokunmaz.

1. Parola: `RECONCILE_TOKEN` (ya da `HEALTH_TOKEN`) değerini ayar dosyasından alın.
2. cPanel > **Cron Jobs** > yeni görev, **10 dakikada bir** (`*/10 * * * *`), komut (tek satır):

   ```
   curl -fsS -m 60 -X POST -H "Authorization: Bearer PAROLA" https://www.maxycell.com.tr/api/payments/iyzico/reconcile > /dev/null
   ```

3. Elle denemek için aynı komutu `> /dev/null` olmadan çalıştırın. Cevap yalnızca sayıdır: `{"ok":true,"active":true,"checked":2,"paid":1,"held":0,"failed":0,"cancelled":1,"waiting":0,"skipped":0,"errors":0}`.
   `401` = parola yanlış, `404` = parola tanımlı değil, `"active":false` = bu sitede kart kapalı.
4. Parolayı adresin sonuna (`?token=`) yazmayın; adresler günlüklere düşer. Yalnızca başlıkla gönderin.

## 6. İnceleme (iyzico) ne görür

- Ürün sayfası → sepet → ödeme: toplam, kargo, KDV ibaresi, satıcı bilgileri ve yasal bağlantılar; ödeme adımında **iyzico ile Öde, Visa, Mastercard**
  logoları (iyzico logo paketindeki dosyalar; renkleri değiştirilmeden). Logo dosyalarını iyzico dokümanındaki *iyzico Logo Paketi* sayfasından
  indirip geliştiriciye verin; siteye alt metinli görsel olarak eklenir.
- Kart seçilince müşteri iyzico'nun güvenli sayfasına gider, 3D Secure ile öder ve **Maxycell'deki sipariş sayfasına** döner (sipariş numarası, ürünler,
  toplam, satıcı satırı, sözleşme ve iade bağlantıları).
- Kart verisi bu sitede hiç girilmez ve saklanmaz. Sitede kart formu **yalnızca geliştirme ortamında** vardır (`IYZICO_CHECKOUT=onsite`); canlıda
  kapalıdır ve değişken yok sayılır (kart verisi sunucudan geçerse PCI kapsamı büyür).

## 7. İade ve iptal

Müşteriye parayı **iyzico** geri verir; WooCommerce'in "İade" düğmesi iyzico'ya ulaşmaz.

1. iyzico paneli > İşlemler: ödemenin `paymentId`'sini siparişin notlarında bulun (`Kart ödemesi alındı. iyzico paymentId ...`).
2. Aynı gün ise **iptal**, ertesi günden itibaren **iade** edin (kısmi iade mümkündür).
3. Sonra WooCommerce'te siparişi **İade edildi** (ya da **İptal edildi**) yapın. WooCommerce'in kendi iade düğmesini kullanmayın.

## 8. Sorun giderme

| Belirti | Anlamı / yapılacak |
| --- | --- |
| Ödemede "Kart ile ödeme şu an kapalı" | iyzico anahtarı yok ya da canlıda `sandbox-` anahtarı var (bölüm 2) ya da `WOO_CONSUMER_KEY/SECRET` eksik. `npm run health` hatayı yazar |
| "Fiyatlar güncellendi, sepeti yenileyin" | Mağazanın hesapladığı toplam, müşteriye gösterilenden farklı (fiyat değişti ya da vergi/yuvarlama). Sipariş "Başarısız" yapılır, ödeme sayfası açılmaz. WooCommerce vergi ayarlarını kontrol edin |
| Siparişte `_iyzico_review` = `fraud` | iyzico risk incelemesi sürüyor; göndermeyin. Karar gelince uzlaştırma kendisi işler |
| `_iyzico_review` = `mismatch` | Tutar ya da para birimi uyuşmuyor; iyzico panelinde işlemi inceleyin, gerekirse iade edip siparişi iptal edin |
| `_iyzico_review` = `store` | Ödeme alındı ama mağaza o sırada güncellenemedi; uzlaştırma yeniden dener. Çalışmıyorsa günlükte `PAID AT IYZICO BUT ORDER NOT UPDATED` satırını arayın |
| Müşteri ödedi, sipariş "beklemede" | Uzlaştırma görevi kurulu mu? (bölüm 5) 5 dakika sonra otomatik kapanır |
| Mağazanın kendi iyzico eklentisi bu siparişlere karışıyor mu | Siparişler `iyzico` ödeme yöntemi kimliğiyle açılır. Mağaza eklentisinin bu siparişleri değiştirmediğini doğrulayın (doğrulanmadı) |

## 9. Henüz yapılmayanlar (bilinçli)

- **İmza doğrulaması** (`X-IYZ-SIGNATURE-V3` / sonuçtaki `signature`): biçimi sandbox'ta kanıtlanmadan açılmadı. Sonuç zaten iyzico'ya sunucudan
  sorularak alınır. iyzico imzayı hesabınızda açınca eklenecek.
- **Webhook** uç noktası: iyzico paneldeki tek bildirim adresi mağaza eklentisine ait olabileceği için kurulmadı; yerine uzlaştırma görevi var.
- Müşterinin kimlik numarası toplanmaz; iyzico'ya sabit bir değer gönderilir (bölüm 1, soru f).

## Test

`tests/unit/card-flow.test.ts`: sahte iyzico ve sahte WooCommerce sunucularıyla gerçek uç noktalar üzerinden tüm akış (sipariş, ödeme sayfası, onay,
eksik tutar ve para birimi, risk incelemesi, mağaza kesintisi sonrası yeniden deneme, reddedilen kart, yinelenen sepet, sipariş iptali, uzlaştırma ve
parola koruması, canlıda sandbox anahtarı). Çalıştırma: `npx vitest run tests/unit/card-flow.test.ts`.

## Bkz. (değişkenler ve kurulum adımları)

- Uzlaştırma görevini cPanel Cron Jobs'a **adım adım** kurma ve elle deneme: [veridyen-kurulum.md](veridyen-kurulum.md) bölüm 9.
- Tüm değişkenler (`RECONCILE_TOKEN`, `IYZICO_ALLOW_SANDBOX_ON_LIVE`, havale için `COMPANY_IBAN*`, zorunlu `COMPANY_*`): `.env.example`. Canlı paket bunları `npm run env:check -- --prod` ile aynı kurallarla denetler.
- `npm run health` raporunda `iyzico.sandboxBlocked`, `iyzico.sandboxOnLive` ve `reconcile.tokenConfigured` alanları bu rehberdeki durumları gösterir.
