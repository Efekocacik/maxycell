# Veridyen NodeJS Hosting'e kurulum (maxycell.com.tr)

Bu rehber, siteyi Veridyen'in **NodeJS Hosting** paketinde (cPanel + Phusion Passenger + CloudLinux) yayına almak içindir.
Kendi sunucunuz (Bulut Sunucu/VPS) varsa daha kolay yol: [sunucu-docker.md](sunucu-docker.md).

Paket Linux x86-64 üzerinde Node 22 ile uçtan uca test edilir (üretim sırasında iyzico SDK'sı paketin içinden denenir). Veridyen'in kendi
sunucusunda bu sürümü ben deneyemedim; aşağıdaki "Sorun giderme" bölümü olası takılmaları kapsar.

## 0. Satın almadan önce destekten teyit alın

1. **Node sürümü:** 22 (ya da en az 20.9) seçilebiliyor mu? Ürün sayfası bir yerde "16-24", başka yerde "16-22" diyor.
2. **Dışarı HTTPS:** Sunucudan dışarıdaki mağazaya ve iyzico'ya HTTPS isteği atılabiliyor mu? Engellenirse sipariş ve ödeme çalışmaz.
3. **Passenger başlangıç dosyası:** "Application startup file" olarak `app.js` verebiliyor muyuz? (cPanel'in standart Node.js ekranı buna izin verir.)

Paket önerisi: **Junior.js** (2 GB RAM) yeter, çünkü derleme sunucuda yapılmaz, hazır paket yüklenir.

## 1. Alan adını hostinge bağlayın (sertifikadan ÖNCE)

Sertifika (AutoSSL) yalnızca alan adı bu hostinge çözümleniyorsa çıkar. Alan adı yeni alındığında Veridyen'in **park** isim sunucularındadır
(`park1/park2.veridyen.com`) ve park sayfasının IP'sini gösterir; tarayıcıda "sertifika hatası" (`ERR_TLS_CERT_ALTNAME_INVALID`) bu yüzden çıkar.

1. cPanel > ana ekranda **Shared IP Address** (Genel Bilgiler) değerini not edin. Karşılama e-postasındaki isim sunucularına da bakın (genelde `ns1/ns2.veridyen.com`).
2. cPanel > **Domains**: `maxycell.com.tr` ve `www.maxycell.com.tr` bu hostingde tanımlı olmalı (ana alan adı ya da eklenmiş alan adı).
3. Veridyen müşteri paneli > Alan Adları > `maxycell.com.tr` > **Nameserver**: park yerine hosting isim sunucularını yazın, kaydedin.
   Alan adında **yapım aşaması (park) sayfası** açıksa kapatın. Yayılma birkaç dakika ile birkaç saat sürer.
4. Kontrol: `npm run domain:check`. `NS` satırı `ns1/ns2`, `A` satırı hosting IP'si olmalı.

## 2. Paketi hazırlayın

Bu depoda zaten hazır; kod değiştirdiğinizde yenilemek için:

```bash
npm run package:cpanel
```

İki dosya üretir (`dist/` git'e girmez):

| Dosya | Ne için |
| --- | --- |
| `dist/maxycell-cpanel.zip` | Yüklenecek paket (gizli bilgi içermez) |
| `dist/maxycell-ayarlar.env` | Aynı ayarlar tek dosyada (gizli): bir kez ana klasöre (`/home/KULLANICI/`) adı değiştirilmeden yüklenir |
| `dist/RUNTIME-ENV.txt` | Aynı değerler, cPanel ekranına elle girmek isterseniz (gizli: kimseyle paylaşmayın) |

Gerçek değerler `.env.production.local` dosyasında durur (git'e girmez). İlk çalıştırmada `ORDER_COOKIE_SECRET` ve `HEALTH_TOKEN`
otomatik üretilir ve orada saklanır, böylece her paketlemede aynı kalır.

Paketi üretmeden önce ayarları denetleyin (aynı kurallar `npm run package:cpanel` içinde de çalışır; hata varsa paket üretilmez):

```bash
npm run env:check -- --prod
```

(`ORDER_COOKIE_SECRET` ve `HEALTH_TOKEN` ilk paketlemede henüz yoksa bu komut onları eksik sayar; `package:cpanel` ilk çalışmada ikisini kendisi üretip saklar.)

Canlıya gidecek paketi üretirken:

- `--skip-build` kullanmayın (o, son derlemeyi olduğu gibi paketler); önce `rm -rf .next` ile eski derlemeyi silin, sonra `npm run package:cpanel` çalıştırın.
- `NEXT_PUBLIC_*` (adres, kargo ücreti) ve `COMPANY_*` (yasal sayfalardaki şirket bilgileri) değerleri **derleme sırasında** okunur ve pakete gömülür.
  Bunlar `deploy/production.env` ya da `.env.production.local` içinde, paketi üretirken hazır olmalı; sonradan hosttaki dosyaya eklemek yasal sayfaları değiştirmez.
- Canlı paket için şu **yedi** şirket değişkeni zorunludur: `COMPANY_LEGAL_NAME`, `COMPANY_TAX_OFFICE`, `COMPANY_TAX_NO`, `COMPANY_MERSIS`, `COMPANY_ADDRESS`,
  `COMPANY_EMAIL`, `COMPANY_PHONE`. Biri boşsa `env:check` ve `package:cpanel` hata verir (derleme de aynı nedenle durur); yer tutucuyla canlıya çıkılmaz.
  Değerler vergi levhası ve imza sirküleriyle birebir aynı olmalı; `COMPANY_EMAIL` sitede görünen tek resmi adrestir ve gerçekten çalışan bir posta kutusu olmalıdır.
  İsteğe bağlı olanlar: `COMPANY_WHATSAPP`, `COMPANY_KEP`, havale bilgisi için `COMPANY_IBAN`, `COMPANY_IBAN_HOLDER`, `COMPANY_BANK_NAME` (aşağıdaki tabloya bakın).
- Canlı pakette sandbox (test) iyzico anahtarı ya da adresi, `localhost` adresi ve tahmin edilebilir parolalar **hata**dır; paket üretilmez.
- Veri klasörü (`DATA_DIR`, bölüm 5 adım 3) `.env.production.local` içinde iki yoldan biriyle verilir:
  `DATA_DIR=/home/KULLANICI/maxycell-data` (tam yol, olduğu gibi kullanılır) ya da yalnızca `CPANEL_USER=KULLANICI` (cPanel kullanıcı adınız, gizli değildir).
  Yalnızca `CPANEL_USER` varsa paket `DATA_DIR=/home/KULLANICI/maxycell-data` satırını kendisi yazar (`maxycell-ayarlar.env` ve `RUNTIME-ENV.txt`);
  `DATA_DIR` yazılıysa `CPANEL_USER` bu iş için kullanılmaz. `env:check -- --prod` ve `package:cpanel` aynı kuralla, paketin yazacağı değeri denetler;
  `env:check` çıktısındaki `Veri` satırı hangisinin kullanıldığını söyler (yolu değil). Sipariş ekranı (`ADMIN_USERS`) ya da Sentos gönderimi
  (`SENTOS_ORDER_PUSH=1`) açıkken ikisi de yoksa bu **hata**dır; paket üretilmez.
- Paket üretilirken iyzico SDK'sı eksiksiz eklenir ve **paketin içinden** denenir (SDK yüklenir, geçici yerel bir sunucuya imzalı bir istek gönderilir). Bu deneme
  başarısız olursa paket üretilmez ve nedenini yazar. İsterseniz derleme yapmadan yalnızca bu denemeyi de çalıştırabilirsiniz: `npm run package:smoke`.

## 3. cPanel'de uygulamayı oluşturun

cPanel > **Node.js Uygulaması Kur** (Setup Node.js App) > **Create Application**:

| Alan | Değer |
| --- | --- |
| Node.js version | 22 (en az 20.9) |
| Application mode | Production |
| Application root | `maxycell` |
| Application URL | `www.maxycell.com.tr` |
| Application startup file | `app.js` |

**Create**'e basın. cPanel örnek bir `app.js` ve `package.json` oluşturabilir; bir sonraki adımda onları siliyoruz.

## 4. Dosyaları yükleyin

1. cPanel > **File Manager** > `maxycell` klasörü. İçindeki örnek dosyaları silin. `node_modules` kısayolu varsa dokunmayın.
2. `maxycell-cpanel.zip` dosyasını bu klasöre yükleyin, sağ tık > **Extract**, sonra zip'i silin.
3. Sonuç şöyle olmalı: `maxycell/app.js` ve `maxycell/runtime/server.js`.
4. Node.js ekranında **Run NPM Install** düğmesine basmayın. Gerekmez: tüm bağımlılıklar `runtime/node_modules` içinde hazır gelir. Kartla ödeme için
   gereken **iyzico SDK'sı da eksiksiz pakettedir** (kendi bağımlılıklarıyla `runtime/node_modules/iyzipay/` altında). Hostta `npm install` çalıştırmak
   gerekmediği gibi, çalıştırıp `node_modules` klasörünü değiştirmek de pakete zarar verebilir.

## 5. Ayarlar (gizli değerler)

Uygulama açılırken (`app.js`) ayarları **ana klasördeki `maxycell-ayarlar.env`** dosyasından okur: `/home/KULLANICI/maxycell-ayarlar.env`,
yani `maxycell` klasörünün **yanında**, içinde değil. Güncelleme yalnızca `maxycell/` içini değiştirdiği için bu dosya hiçbir güncellemede silinmez.
Ayarları cPanel ekranına tek tek yazmak gerekmez:

1. File Manager'ı açın; ilk açılan klasör ana klasördür (`/home/KULLANICI`, içinde `public_html` ve `maxycell` görünür).
2. `dist/maxycell-ayarlar.env` dosyasını **buraya**, adını değiştirmeden yükleyin. Tarayıcı adın sonuna `.txt` eklerse de olur (`maxycell-ayarlar.env.txt`).
3. File Manager'da `maxycell` klasörünün **dışında** bir klasör açın: `/home/KULLANICI/maxycell-data`. Privé davetleri, **bayilik başvuruları**, sipariş ekranının kayıtları (`admin-orders.jsonl`, 365 gün; `admin-audit.jsonl`) ve Sentos'un aldığı siparişlerin kaydı (`sentos-orders.json`) burada kalıcı durur; uygulama klasöründe olsaydı güncellemede silinirdi.
   Dosyadaki `DATA_DIR` satırı bu klasörü gösterir: paketlerken `DATA_DIR` verdiyseniz o yol, yalnızca `CPANEL_USER` verdiyseniz `/home/<CPANEL_USER>/maxycell-data` yazılır (bölüm 2).
   Açtığınız klasör bu satırdakiyle aynı olmalı; kullanıcı adınız farklıysa satırı düzeltin. İkisini de vermediyseniz dosyada `DATA_DIR` satırı yoktur; `DATA_DIR=/home/KULLANICI/maxycell-data` satırını (tam yol) kendiniz ekleyin.
   Sipariş ekranı (`ADMIN_USERS`) ya da Sentos gönderimi (`SENTOS_ORDER_PUSH=1`) açıksa `DATA_DIR` **zorunludur**: yoksa `npm run env:check -- --prod` ve `npm run package:cpanel` hata verir
   (paket üretilmez); satır hosttaki dosyada eksikse canlı `/api/health` raporunda `HATA · DATA_DIR` satırı çıkar. Doğru kurulumda raporda `"dataDirCustom": true` görünür (yalnızca evet/hayır; yol gösterilmez).

Bu dosya gizli bilgi içerir (`ORDER_COOKIE_SECRET`, `HEALTH_TOKEN`, mağaza adresi). File Manager'da dosyaya sağ tık > **Change Permissions** ile izni **600** yapın (yalnızca siz okuyup yazın). Uygulama klasörü `public_html` dışında olduğu için web'den erişilemez. Yine de dosyayı e-postayla göndermeyin.

Dosyaya sonradan ekleyebileceğiniz isteğe bağlı değişkenler (ayrıntı: `.env.example`). Bunlar çalışma anında okunur, **Restart** yeterlidir, yeniden paket gerekmez
(`COMPANY_*` hariç: o yedi yasal bilgi derleme sırasında okunur):

| Değişken | Ne için | Not |
| --- | --- | --- |
| `RECONCILE_TOKEN` | Ödeme uzlaştırma görevinin (bölüm 9) parolası | İsteğe bağlı. Boşsa `HEALTH_TOKEN` kullanılır; ikisi de yoksa uç nokta yoktur. `openssl rand -hex 24`, diğer parolalardan farklı |
| `IYZICO_ALLOW_SANDBOX_ON_LIVE` | Canlıda **bilerek** test anahtarı denemek | Varsayılan **kapalı** (boş). Kapalıyken canlıda `sandbox-` anahtarı yok sayılır (sitede iyzico devre dışı kalır). `1` yazarsanız kart açılır ama her kart siparişi askıda kalır, **gönderilmemelidir**. İş bitince silin ([kart-odeme.md](kart-odeme.md) bölüm 2) |
| `ADMIN_USERS`, `ADMIN_SESSION_SECRET` | Sipariş ekranı (`/yonetim`) hesapları ve oturum anahtarı | İsteğe bağlı; boşken ekran yoktur (404). Satırı bilgisayarda `npm run admin:sifre` üretir, anahtar `openssl rand -hex 32` (diğer parolalardan farklı). Adımlar: [yonetim.md](yonetim.md) |
| `WOO_ADMIN_KEY`, `WOO_ADMIN_SECRET`, `WOO_ADMIN_WRITE` | Sipariş ekranında güncel durum ve butonlar | İsteğe bağlı; yalnızca bu ekranda kullanılır, ödeme akışını değiştirmez. teknokalite'de Okuma ya da Okuma/Yazma REST anahtarı; `WOO_ADMIN_WRITE=1` butonları açar ([yonetim.md](yonetim.md) bölüm 2) |
| `SENTOS_URL`, `SENTOS_API_KEY`, `SENTOS_API_SECRET`, `SENTOS_ORDER_PUSH` | Siparişlerin Sentos'a "Maxycell" kanalıyla düşmesi | İsteğe bağlı, varsayılan kapalı. Sentos → Hesabım; açmadan önce deneme ve cron: [sentos.md](sentos.md) |
| `COMPANY_IBAN`, `COMPANY_IBAN_HOLDER`, `COMPANY_BANK_NAME` | Havale/EFT seçeneğinde sipariş onay sayfasında görünen banka bilgisi | İsteğe bağlı. Blok yalnızca `COMPANY_IBAN` geçerli bir TR IBAN ise görünür; değerleri banka dekontundan alın, hesap sahibi unvanı vergi levhasıyla aynı olmalı |

Bayilik başvurularının e-postayla da size gelmesi için `docs/bayilik-formu.md` adımlarını yapıp çıkan adresi bu dosyaya `DEALER_WEBHOOK_URL=...` satırı olarak ekleyin (File Manager'da dosyayı düzenleyin) ve uygulamayı Restart edin.

İsterseniz aynı değerleri Node.js uygulaması ekranındaki **Environment variables** bölümüne tek tek de girebilirsiniz (`dist/RUNTIME-ENV.txt`);
orada girilen bir değer dosyadakinin önüne geçer.

Sonra uygulamayı **Restart** edin ve https://www.maxycell.com.tr adresini açın.

Ayarların okunduğunu iki yerden görürsünüz: `npm run health -- https://www.maxycell.com.tr` raporunda `"settings": "home"` yazar; dosya bulunamazsa
herkese açık `https://www.maxycell.com.tr/api/health` adresi `503 {"ok":false,"orders":"unavailable"}` döner (bir çalışma izleme servisine
bu adresi verirseniz siparişlerin kapandığı an haber alırsınız) ve `stderr.log` içinde `[maxycell] AYAR DOSYASI BULUNAMADI` satırı çıkar.
Eski kurulumdaki `runtime/.env.production.local` de hâlâ okunur ama güncellemede silinir; ana klasördeki dosyaya geçin.

## 6. SSL ve yönlendirmeler

- cPanel > **SSL/TLS Status**: `maxycell.com.tr` ve `www.maxycell.com.tr` satırlarını işaretleyip **Run AutoSSL** (ücretsiz). Adım 1'deki DNS yayılmadan çalışmaz; "DCV failed" hatası DNS'in henüz yayılmadığı anlamına gelir, birkaç saat sonra tekrar deneyin (AutoSSL günde bir de kendiliğinden dener). Sertifika çıkınca **Domains** ekranında **Force HTTPS Redirect** açın.
- Kök alan (`maxycell.com.tr`) için cPanel > **Redirects**: `https://www.maxycell.com.tr/` adresine **301** yönlendirme. (Uygulama da kök alan
  isteklerini www'ye yönlendirir, ama istek uygulamaya ulaşırsa.)

### http → https yönlendirmesi (www dahil)

`http://www.maxycell.com.tr` yönlendirilmezse sayfa şifresiz açılır: yazı tipleri yüklenmez, **sepet kaybolur** (http ve https tarayıcıda ayrı depolama kullanır)
ve ödeme sayfası şifresiz erişilebilir olur. Bu yönlendirme **hosting katmanında** yapılır, uygulamada değil (uygulama, sunucunun arkasında isteğin http mi https mi
olduğunu güvenle bilemez; yanlış kurulan bir kural sonsuz yönlendirme döngüsüne ve siteyi kapatmaya yol açar):

1. cPanel > **Domains**: `www.maxycell.com.tr` satırında **Force HTTPS Redirect** anahtarını açın. `maxycell.com.tr` satırında da açın.
   (AutoSSL sertifikası çıkmadan açmayın; sertifika yokken tarayıcılar hata verir.)
2. Anahtar yoksa ya da çalışmazsa Veridyen desteğinden aynı yönlendirmeyi isteyin. `.htaccess` ile yapılacaksa Passenger satırlarına dokunulmamalı ve
   döngüye karşı `RewriteCond %{HTTPS} off` koşulu bulunmalı.
3. Doğrulama (bilgisayarınızın terminalinden):

```bash
curl -sI http://www.maxycell.com.tr/odeme | head -3          # beklenen: 301 (ya da 308) ve Location: https://www.maxycell.com.tr/odeme
curl -sI http://maxycell.com.tr/urunler/cr2032 | head -3     # beklenen: Location: https://www.maxycell.com.tr/urunler/cr2032 (yol korunur)
curl -sI https://www.maxycell.com.tr/odeme | head -1         # beklenen: HTTP/2 200 (yönlendirme döngüsü yok)
curl -sIL -m 15 http://www.maxycell.com.tr/ | grep -ci '^location' # beklenen: 1 ya da 2; 10+ ise döngü var, anahtarı hemen kapatın
```

Birinci komut hâlâ `200` veriyorsa yönlendirme yoktur. Üçüncü komut `301/308` veriyorsa döngü vardır: Force HTTPS anahtarını kapatın.

## 7. Doğrulama

```bash
npm run domain:check          # DNS, HTTPS, kök → www yönlendirmesi, sağlık raporu
npm run health -- https://www.maxycell.com.tr
```

Beklenen: `network.clientIpSource` değeri `x-forwarded-for` ya da `x-real-ip` olmalı (hız sınırı ziyaretçi adresine göre çalışır; "none" yazıyorsa `docs/guvenlik.md` "Ziyaretçi adresi" bölümüne bakın). Sipariş modu `store-api`, katalogda canlı bağlı ürünler, `orderCookieSecret` tanımlı, simülasyon kapalı.
Son olarak sitede bir **kapıda ödeme** test siparişi verin; mağazanın WooCommerce panelinde görünmeli (sonra iptal edin).
Kartla ödeme için iyzico anahtarları girildikten sonra `npm run health` raporundaki `card` alanı `hosted` olmalıdır (anahtar yokken mağaza yönlendirmesi modundadır).
Raporda ayrıca şunlara bakın: `iyzico.sandboxBlocked` (`true` ise canlı sitede test anahtarı girilmiş ve yok sayılıyor; sitede iyzico kapalıdır (anahtar yokmuş gibi davranır), canlı anahtarı girin), `iyzico.sandboxOnLive`
(`true` ise test anahtarı bilerek açık; siparişler askıda, gönderilmemeli), `reconcile.tokenConfigured` (uzlaştırma görevi için parola var mı; yalnızca evet/hayır görünür, değer asla),
`catalog.inStock` (satın alınabilir ürün sayısı) ve `warnings` (hata/uyarı listesi boş olmalı).

## 8. Güncelleme

Ayar dosyası ana klasörde (`/home/KULLANICI/maxycell-ayarlar.env`, bölüm 5) durduğu için güncellemeden etkilenmez. Yine de hiçbir şeyi silmeden başlayın:

1. Bilgisayarda `rm -rf .next`, sonra `npm run package:cpanel` (bkz. bölüm 2). Çıktının sonunda "SDK ... yüklendi, imzalı istek gitti" satırı görünmeli.
2. File Manager (Show Hidden Files açık) → `maxycell/` içinde `runtime` klasörünün adını `runtime-eski` yapın. **Hiçbir şeyi silmeyin.**
3. Yeni `maxycell-cpanel.zip`'i `maxycell/` içine yükleyin → **Extract** (yeni `runtime`, `app.js` ve `settings.cjs` gelir; üzerine yazılsın) → zip'i silin.
4. Ana klasörde `maxycell-ayarlar.env` olduğundan emin olun (bölüm 5). Eski kurulumdan geliyorsanız ve yalnızca `runtime-eski/.env.production.local` varsa,
   o dosyayı ana klasöre **Move** ile taşıyıp adını `maxycell-ayarlar.env` yapın, izni **600**.
5. Node.js ekranında **Restart**.
6. Siteyi açıp kontrol edin: ana sayfa, bir ürün, sepet, `npm run health -- https://www.maxycell.com.tr` (`settings: home`, sipariş modu `store-api`, `orderCookieSecret` tanımlı, `card` beklenen mod).
7. **Her şey çalışıyorsa** `runtime-eski` klasörünü silin. Sorun çıkarsa: yeni `runtime` klasörünün adını `runtime-yeni` yapın, `runtime-eski` adını `runtime` yapın, **Restart**.

`DATA_DIR` ile gösterilen `maxycell-data` klasörü `maxycell/` dışında olduğu için bu işlemlerden etkilenmez; ona dokunmayın.

## 9. Ödeme uzlaştırma görevi (cPanel Cron Jobs)

Kartla ödeyip sekmeyi kapatan ya da siteye dönemeyen müşterinin siparişi "beklemede" kalırdı. Bu görev 10 dakikada bir sitenin uzlaştırma adresini çağırır:
ödenmiş siparişi kapatır, reddedileni "başarısız" yapar, terk edilmiş olanı iptal eder. Ayrıntı ve cevap örnekleri: [kart-odeme.md](kart-odeme.md) bölüm 5.
Kart anahtarları girilmeden de kurabilirsiniz; o zamana kadar adres `"active":false` döner ve hiçbir şeye dokunmaz.

1. Parolayı alın: hosttaki `maxycell-ayarlar.env` dosyasında `RECONCILE_TOKEN` (yoksa `HEALTH_TOKEN`) değerini kopyalayın. Başka yere yazmayın.
2. cPanel > **Cron Jobs** > **Add New Cron Job**. "Common Settings" listesinde 10 dakikalık seçenek yoktur; alanları elle doldurun:
   Minute `*/10`, Hour `*`, Day `*`, Month `*`, Weekday `*`.
3. **Command** alanına tek satır olarak yapıştırın (`PAROLA` yerine kopyaladığınız değeri yazın; parolada `%` karakteri olmamalı, `openssl rand -hex` çıktısında olmaz):

   ```
   curl -fsS -m 60 -X POST -H "Authorization: Bearer PAROLA" https://www.maxycell.com.tr/api/payments/iyzico/reconcile > /dev/null
   ```

4. **Add New Cron Job**. Parola cPanel'deki görev listesinde görünür; hesabınıza yalnızca siz erişiyorsanız sorun yok. Parolayı adresin sonuna (`?token=`) **yazmayın**, yalnızca başlıkla gönderin.
5. Elle denemek için aynı komutu `> /dev/null` olmadan terminalde çalıştırın. Beklenen cevap sayılardan oluşur, müşteri bilgisi içermez:
   `{"ok":true,"active":true,"checked":0,"paid":0,"held":0,"failed":0,"cancelled":0,"waiting":0,"skipped":0,"errors":0}`.
   `401` = parola yanlış, `404` = parola tanımlı değil (uç nokta yok), `"active":false` = bu sitede kart henüz kapalı, `"busy":true` = önceki çalışma sürüyor.
6. iyzico panelindeki **bildirim (webhook) adresini değiştirmeyin**: büyük olasılıkla mağazanın kendi iyzico eklentisine aittir. Bu site webhook'a dayanmaz, bu görev yeter.
7. Parolayı yenilediğinizde (sızıntı şüphesi) cron komutundaki değeri de güncelleyin; aksi halde görev `401` alır ve sessizce çalışmaz. `npm run health` raporundaki
   `reconcile.tokenConfigured` yalnızca parolanın var olduğunu söyler, görevin çalıştığını değil; ilk gün bir kez elle deneyin.

## Sorun giderme

| Belirti | Olası neden ve çözüm |
| --- | --- |
| 503 / "Incomplete response" | Uygulama açılamadı. Node.js ekranındaki log bağlantısına ya da `maxycell` klasöründeki `stderr.log` dosyasına bakın. |
| `Cannot find module './runtime/server.js'` | Zip yanlış katmana açıldı. `app.js` ile `runtime/` yan yana, `maxycell` klasörünün hemen içinde olmalı. |
| `Node.js 20.9.0 or higher is required` | Node.js ekranında sürümü 22 (en az 20.9) yapın, Restart. |
| Sayfalar açılıyor ama sipariş "şu an alınamıyor" der, kart seçeneği yok, `/api/health` 503 | Site ayarsız açılmış. Ana klasörde `maxycell-ayarlar.env` yok ya da yanlış yerde (bölüm 5). Dosyayı koyup **Restart**; `stderr.log` içinde `[maxycell] ayarlar yüklendi` satırı görünmeli. |
| Sayfalar açılıyor ama fiyatlar eski | Ortam değişkeninde `WOO_URL` eksik ya da dışarı HTTPS engelli. `npm run health` raporuna ve desteğe bakın. |
| Sipariş sayfası "bu sipariş burada açılamıyor" der | `ORDER_COOKIE_SECRET` eksik ya da uygulama yeniden başlayınca değişti. Sabit bir değer girili olmalı. |
| Kartla ödeme 502 / "Cannot find module" (iyzipay ya da postman-request) | Paket eski ya da eksik. Güncel paketi `npm run package:cpanel` ile üretin (SDK'yı denemeden paket üretmez) ve bölüm 8'deki gibi yükleyin. Hostta `npm install` çalıştırmayın. |
| `env:check` ya da `package:cpanel` "Şirket bilgisi eksik" der | Yedi zorunlu `COMPANY_*` değişkeninden biri boş (bölüm 2). `.env.production.local` içine yazıp yeniden paketleyin; adı hata satırında yazar |
| `npm run health` `iyzico.sandboxBlocked: true` der, `card` değeri `hosted` değil | Canlı sitede `sandbox-` anahtarı var, bu yüzden iyzico anahtarları yok sayılıyor. Canlı anahtarı ve `IYZICO_BASE_URL=https://api.iyzipay.com` değerini girin ([kart-odeme.md](kart-odeme.md) bölüm 2, 4) |
| Cron görevi `401` alıyor | Komuttaki parola ayar dosyasındakiyle aynı değil (parola değişmiş olabilir). Bölüm 9, adım 7 |
| Görseller bozuk | `runtime/node_modules/@img` içinde `sharp-linux-x64` olmalı. Paketi `npm run package:cpanel` ile yeniden üretin. |
| Çok fazla istek (429) hataları | Hız sınırı IP başınadır. Sunucu gerçek ziyaretçi IP'sini `X-Forwarded-For` başlığıyla iletmiyorsa herkes tek IP görünür; destekten başlığı sorun. |

## Bilinen sınırlar

- Hız sınırı sunucu işlemi başına bellektedir (Redis yok). Tek işlem çalışan bu kurulumda yeterlidir.
- İyzico anahtarları girilmediği sürece karttan ödeme mağazanın ödeme sayfasına yönlenir; her kartlı siparişte ödenen tutar iyzico panelinden kontrol edilmelidir ([magaza-kart.md](magaza-kart.md)).
  Kendi iyzico anahtarlarınızı alınca `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL` değişkenlerini ana klasördeki `maxycell-ayarlar.env` dosyasına ekleyip
  Restart edin (ve mağazanın REST anahtarlarını `WOO_CONSUMER_KEY/SECRET` olarak girin). Yeniden paket yüklemek gerekmez; SDK pakette hazırdır.
  Ayrıntı ve canlıya anahtar koyarken dikkat edilecekler: [kart-odeme.md](kart-odeme.md).
- `NEXT_PUBLIC_*` değerleri (adres, kargo ücreti) pakete derleme sırasında gömülür: `deploy/production.env` dosyasını değiştirip paketi yeniden üretin.
- Yasal sayfalardaki şirket bilgileri (`COMPANY_*`) de derleme sırasında okunur: `.env.production.local` dosyasına yazıp paketi yeniden üretin. Yedi zorunlu değişken bölüm 2'de.
- Uzlaştırma görevi (bölüm 9) hostun cron'una bağlıdır; çalışmazsa ödeyip dönmeyen müşterilerin siparişleri elle kapatılmalıdır (WooCommerce > Siparişler > "Beklemede" + iyzico panelinde ödeme var mı).
