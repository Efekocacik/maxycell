# Güvenlik: neler var, nasıl işletilir

Bu sayfa, sitede alınan önlemleri ve sizin (işletmeci olarak) düzenli yapmanız gerekenleri özetler.

## Sitede alınan önlemler

**Sipariş ve formlar**
- Her istek aynı siteden gelmeli (başka siteden sipariş verilemez), boyut sınırı ve IP başına hız sınırı var.
- Sahte sipariş seline karşı: aynı telefon saatte en çok 4, aynı e-posta 6 sipariş verebilir; tüm site için saatlik sigorta var (`ORDER_HOURLY_CAP`, varsayılan 200). Kapıda ödeme ödeme gerektirmediği için bu sınırlar önemlidir.
  Kart denemelerinin sayacı ayrıdır ve daha gevşektir (telefon başına 12, e-posta başına 20): reddedilen kartla tekrar deneyen müşteri ya da iyzico'nun test serisi kapıda ödeme sınırına takılmasın diye. Kart denemeleri yine IP sınırına ve site geneli sigortaya sayılır.
  Aynı kişinin aynı sepeti 10 dakika içinde tekrar göndermesi ikinci bir bekleyen sipariş açmaz (çift tıklama, "geri" tuşu).
- Her siparişe, müşterinin sözleşme/aydınlatma onayının zamanı, metin sürümü (`CONSENT_VERSION`) ve alınabildiyse IP adresi kaydedilir; uyuşmazlıkta hangi metni kabul ettiği gösterilebilir. Metin her değiştiğinde `src/lib/legalCopy.ts` içindeki sürüm ve tarih birlikte güncellenir.
- Fiyat teklifi (`/api/quote`) mağazayı yormasın diye yalnızca bilinen il, ödeme yöntemi ve 5 haneli posta kodu kabul eder, kısa süreli önbellek ve genel dakika sınırı kullanır.
- Ad, adres ve notlardan görünmez/yön değiştiren karakterler ve `<` `>` işaretleri temizlenir; sepet 200 çeşitle (tüm katalogdan fazla), adet 99 ile sınırlıdır; il listeden seçilmelidir.
- Bayilik ve Privé kayıtları tek satırlık (JSONL) dosyaya eklenir (aynı anda gelen başvurular birbirini ezmez), dosya 8 MB'ta durur (disk doldurma saldırısı olmaz).
- Google E-Tablolar'a giden metinlerde `=`, `+`, `-`, `@` ile başlayanlar etkisizleştirilir (formül enjeksiyonu: tablonuza kötü formül yazdırılamaz).

**Ödeme**
- Kartlı ödeme her zaman başka bir sayfada alınır: iyzico anahtarları tanımlıysa iyzico'nun kendi güvenli sayfasında, değilse mağazanın ödeme sayfasında. Kart bilgisi bu sitede girilmez, saklanmaz, günlüğe yazılmaz.
  Sitede kart formu (`IYZICO_CHECKOUT=onsite`) yalnızca geliştirmede vardır; canlıda kapalıdır ve değişken yok sayılır (kart verisi sunucudan geçerse PCI kapsamı büyür; `env:check` bunu hata sayar).
- Ödeme sayfasına yönlendirme yalnızca mağazanın kendi adresine ya da ödeme sağlayıcının (iyzico) alan adına yapılır; başka adres gelirse yok sayılır.
- Sipariş onay sayfası, siparişi veren tarayıcıdaki imzalı (HMAC) ve httpOnly çerezle açılır; sipariş numarası tahmin edilerek başkasının bilgisi görülemez.
- Sitede kendi iyzico anahtarlarınız tanımlıysa: müşterinin tarayıcısından gelen hiçbir bilgiye güvenilmez; sonuç iyzico'ya sunucudan sorulur. Tutar, para birimi ve sipariş numarası siparişle birebir uyuşmuyorsa sipariş
  otomatik serbest bırakılmaz, askıya (on-hold) alınır; iyzico'nun risk incelemesi sürüyorsa da askıda bekler. Doğrulanamayan "başarısız" çağrılar siparişi değiştirmez.
- **Canlı sitede test (sandbox) anahtarı kabul edilmez.** Gerçek mağazaya sahte parayla "ödenmiş" sipariş düşmesin diye `sandbox-` anahtarı canlıda yok sayılır (sitede iyzico devre dışı kalır) ve `env:check`, `package:cpanel`, `/api/health` hata verir.
  Bilinçli deneme için `IYZICO_ALLOW_SANDBOX_ON_LIVE=1`: o zaman her kart siparişi askıda kalır ve TEST rozeti taşır; gönderilmez, iş bitince hepsi iptal edilir (bkz. [kart-odeme.md](kart-odeme.md)).
- **Uzlaştırma uç noktası** (`/api/payments/iyzico/reconcile`, cron için): parola olmadan **yoktur** (404). Parola `RECONCILE_TOKEN` (yoksa `HEALTH_TOKEN`) yalnızca `Authorization: Bearer` başlığıyla kabul edilir,
  adrese yazılamaz (günlüğe düşmez), karşılaştırma sabit sürelidir, hız sınırı vardır ve cevap yalnızca sayılardır (müşteri bilgisi dönmez). Aynı anda tek çalışma yürür.
  Bu uç nokta, iyzico'ya sorup yalnızca bu sitenin açtığı bekleyen kart siparişlerini sonuçlandırır; kapıda ödeme ve havale siparişlerine dokunmaz.

**Tarayıcı korumaları**
- Başlıklar: CSP (yalnızca kendi alan adı ve iyzico), HSTS, `X-Frame-Options: DENY`, `nosniff`, COOP `same-origin`, kısıtlı Permissions-Policy.
- Sayfaya gömülen yapılandırılmış veri (JSON-LD) `</script>` ile kaçışa karşı temizlenir. Görsel optimizasyonu başka sunuculardan dosya çekemez.

**Gizli bilgiler**
- Tüm gizli değerler tek yerde (`env.ts`) okunur ve tarayıcıya gömülemez. `NEXT_PUBLIC_` ile gizli değer tanımlanırsa kurallar hata verir.
- `npm run env:check -- --prod` ve `/api/health` (yalnızca `HEALTH_TOKEN` ile) şunları denetler: eksik/kısa/tahmin edilebilir sırlar (`ORDER_COOKIE_SECRET`, `HEALTH_TOKEN`, `RECONCILE_TOKEN`), aynı değerin iki yerde kullanılması, dosya izinleri,
  canlıda test anahtarı, eksik şirket bilgisi, IBAN yazım hatası. `npm run package:cpanel` aynı kuralları canlı kipte çalıştırır ve hata varsa paket üretmez. `/api/health` raporu sırların kendisini hiç göstermez; yalnızca tanımlı olup olmadıklarını
  (`reconcile.tokenConfigured`, `orderCookieSecret`) ve `iyzico.sandboxBlocked` / `sandboxOnLive` durumunu söyler.
- Git'te ya da geçmişinde anahtar/parola yoktur (tarandı). `.env*` dosyaları git dışındadır.

## Ziyaretçi adresi (hız sınırı için)

Hız sınırları ziyaretçi adresine göre çalışır. Adres, sitenin önündeki sunucunun eklediği `X-Forwarded-For` başlığından **sağdan** okunur (istemcinin
gönderdiği sahte başlık işe yaramaz). Canlıya aldıktan sonra bir kez bakın:

```bash
npm run health -- https://www.maxycell.com.tr      # network.clientIpSource
```

- `x-forwarded-for`: tamam.
- `none`: hosting adresi `X-Forwarded-For` ile iletmiyor; site ziyaretçileri tarayıcı parmak iziyle ayırır (çalışır, ama kararlı bir IP kadar sağlam değildir).
  `X-Real-IP` başlığı varsayılan olarak **okunmaz**: hostun vekili onu kendisi yazmıyorsa değeri ziyaretçinin uydurduğu adrestir ve iyzico'ya alıcı
  adresi diye giderdi. Hosting desteği "X-Real-IP'yi biz yazıyoruz, istemcininkini siliyoruz" derse ayar dosyasına `TRUST_X_REAL_IP=1` ekleyin.
- Önünüzde iki vekil varsa (örn. Cloudflare + sunucu) `TRUSTED_PROXY_HOPS=2` yazın.

## Sizin yapacaklarınız

| Ne zaman | Ne |
| --- | --- |
| Hosting kurulumunda | Ana klasördeki `maxycell-ayarlar.env` izni **600**; Node.js ekranında yalnızca site kullanıcısı erişsin |
| Her güncellemede | `git pull` + `npm audit --omit=dev` (üretim bağımlılıkları) ve `npm run package:cpanel` ile yeniden paketleyin |
| Ayda bir | WooCommerce'te şüpheli/sahte siparişleri kontrol edin; mağaza ve WordPress eklentilerini güncel tutun (saldırıların çoğu eski eklentilerden gelir) |
| Parola/anahtar sızdığından şüphelenirseniz | `ORDER_COOKIE_SECRET`, `HEALTH_TOKEN` ve varsa `RECONCILE_TOKEN` değerlerini yenileyin (`openssl rand -hex 32` / `-hex 24`). Eski sipariş onay çerezleri geçersiz olur; müşteriler siparişlerini mağaza e-postasından izler. `RECONCILE_TOKEN` (ya da `HEALTH_TOKEN`) değişince **cPanel Cron Jobs komutundaki parolayı da** güncelleyin, yoksa uzlaştırma görevi `401` alır. WooCommerce REST anahtarı kullanıyorsanız onu da yenileyin. iyzico anahtarı sızdıysa iyzico panelinden yenileyin |
| Canlıya iyzico anahtarı koyarken | Yalnızca iyzico'nun **maxycell.com.tr için** verdiği canlı anahtar çiftini kullanın; test anahtarını ve mağazanın eski anahtarlarını canlıya koymayın. Sonra `npm run health` ile `iyzico.sandboxBlocked: false` ve `warnings` listesinin boş olduğunu görün |
| Her iade/iptalde | Parayı iyzico paneli geri verir, WooCommerce'in "İade" düğmesi iyzico'ya ulaşmaz: önce iyzico panelinde iptal/iade, sonra siparişi WooCommerce'te "İade edildi/İptal edildi" yapın ([kart-odeme.md](kart-odeme.md) bölüm 7) |
| Ayda bir (kart açıkken) | WooCommerce'te uzun süredir "Beklemede" kalan kart siparişi var mı bakın; varsa uzlaştırma görevi (cron) çalışmıyor demektir ([veridyen-kurulum.md](veridyen-kurulum.md) bölüm 9) |
| Hesaplarda | Veridyen, GitHub, Google ve WordPress hesaplarında iki adımlı doğrulamayı açın; GitHub'da `main` dalını korumalı yapın |

## Bilinen ve kabul edilen noktalar

- **CSP `'unsafe-inline'`:** Next.js sayfa etkileşimi için satır içi betik kullanır. Nonce'lu CSP tüm sayfaları dinamik yapıp hızı düşürür; bunun yerine tüm veri girişi yukarıdaki doğrulama ve çıkış temizliğiyle korunur.
- **Bağımlılık açıkları (npm audit):** 27 Kasım 2026 itibarıyla 0 açık. Next.js 16.4.6'ya yükseltildi (16.4.1'deki yedi "orta" açık: görsel
  optimizasyonunda SVG engelinin aşılması, kendi sunucusunda çalışan uygulamalarda istemciler arası yanıt karışması, Edge'de HttpOnly çerez sızıntısı,
  `use cache` önbellek sızıntıları). iyzico SDK'sının altındaki `qs` ve `uuid`, `package.json` içindeki `overrides` ile yamalı sürümlere sabitlendi;
  paketleme betiği de aynı sabitlemeyi uygular.
- **Mağaza yönlendirmeli kartta tutar:** kendi iyzico anahtarlarınız yokken kart tutarını mağazanın sepeti belirler ve değiştirilebilir. Göndermeden
  önce iyzico panelinde tutarı kontrol edin; kalıcı çözüm kendi anahtarlarınızdır ([magaza-kart.md](magaza-kart.md)).
- **İstek gövdesi sınırı:** API'ler gövdeyi bayt sayarak okur (`readJson`/`readForm`), `Content-Length` göndermeyen parçalı istekler de sınırı aşınca 413 alır.
- **Kişisel veri günlüğe yazılmaz:** bayilik ve Privé kayıtları hiçbir koşulda `stderr.log`'a yazılmaz; yalnızca kaydın nereye gidemediği yazılır.
- **iyzico yanıt imzası doğrulanmıyor:** sonuç, müşterinin tarayıcısından değil iyzico'ya sunucudan sorularak alınır; yanıttaki imza alanı (`X-IYZ-SIGNATURE-V3`) ise biçimi sandbox'ta kanıtlanana ve iyzico hesabınızda açılana kadar kontrol edilmez. Webhook de bu yüzden yoktur, yerine uzlaştırma görevi çalışır ([kart-odeme.md](kart-odeme.md) bölüm 9). Yüksek uyarıların tamamı geliştirme araçlarındadır (eslint), canlıya girmez.
- **Hız sınırı bellektedir:** uygulama yeniden başlayınca sıfırlanır; tek süreç için yeterlidir. Çok sunuculu kurulumda ortak bir Redis gerekir.
- **Gerçek saldırı koruması sunucu/ağ katmanındadır:** DDoS ve işletim sistemi (kernel) saldırılarına karşı koruma Veridyen'in altyapısındadır; sitenin yapabileceği, saldırıyı yavaşlatmak ve zararı sınırlamaktır. Sunucu (Docker/VPS) alırsanız: `unattended-upgrades` açın, SSH'ta parola girişini kapatıp anahtar kullanın, yalnızca 22/80/443 portlarını açın (`docs/sunucu-docker.md`).
