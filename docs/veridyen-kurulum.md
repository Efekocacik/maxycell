# Veridyen NodeJS Hosting'e kurulum (maxycell.com.tr)

Bu rehber, siteyi Veridyen'in **NodeJS Hosting** paketinde (cPanel + Phusion Passenger + CloudLinux) yayına almak içindir.
Kendi sunucunuz (Bulut Sunucu/VPS) varsa daha kolay yol: [sunucu-docker.md](sunucu-docker.md).

Paket Linux x86-64 üzerinde Node 22 ile uçtan uca test edildi (76 testin 75'i geçer, biri bilinçli atlanır). Veridyen'in kendi sunucusunda
bu sürümü ben deneyemedim; aşağıdaki "Sorun giderme" bölümü olası takılmaları kapsar.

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
| `dist/maxycell-ayarlar.env` | Aynı ayarlar tek dosyada (gizli): `runtime/` içine yüklenip `.env.production.local` yapılır |
| `dist/RUNTIME-ENV.txt` | Aynı değerler, cPanel ekranına elle girmek isterseniz (gizli: kimseyle paylaşmayın) |

Gerçek değerler `.env.production.local` dosyasında durur (git'e girmez). İlk çalıştırmada `ORDER_COOKIE_SECRET` ve `HEALTH_TOKEN`
otomatik üretilir ve orada saklanır, böylece her paketlemede aynı kalır.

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
4. Node.js ekranında **Run NPM Install** düğmesine basmayın. Gerekmez; bağımlılıklar `runtime` içinde hazır gelir.

## 5. Ayarlar (gizli değerler)

Sunucu, `runtime` klasöründeki **`.env.production.local`** dosyasını açılırken okur. Bu yüzden ayarları cPanel ekranına tek tek yazmak gerekmez:

1. `dist/maxycell-ayarlar.env` dosyasını File Manager ile `maxycell/runtime/` klasörüne yükleyin.
2. Dosyaya sağ tık > **Rename** ile adını `.env.production.local` yapın (başında nokta var, File Manager'da "Show Hidden Files" açık olmalı).
3. File Manager'da `maxycell` klasörünün **dışında** bir klasör açın: `/home/KULLANICI/maxycell-data`. Privé davetleri ve **bayilik başvuruları** burada kalıcı durur (dosyadaki `DATA_DIR` satırı bu yolu gösterir); uygulama klasöründe olsaydı güncellemede silinirdi. Kullanıcı adınız dosyadakinden farklıysa `DATA_DIR` satırını düzeltin.

Bu dosya gizli bilgi içerir (`ORDER_COOKIE_SECRET`, `HEALTH_TOKEN`, mağaza adresi). File Manager'da dosyaya sağ tık > **Change Permissions** ile izni **600** yapın (yalnızca siz okuyup yazın). Uygulama klasörü `public_html` dışında olduğu için web'den erişilemez. Yine de dosyayı e-postayla göndermeyin.

Bayilik başvurularının e-postayla da size gelmesi için `docs/bayilik-formu.md` adımlarını yapıp çıkan adresi bu dosyaya `DEALER_WEBHOOK_URL=...` satırı olarak ekleyin (File Manager'da dosyayı düzenleyin) ve uygulamayı Restart edin.

İsterseniz aynı değerleri Node.js uygulaması ekranındaki **Environment variables** bölümüne tek tek de girebilirsiniz (`dist/RUNTIME-ENV.txt`).

Sonra uygulamayı **Restart** edin ve https://www.maxycell.com.tr adresini açın.

## 6. SSL ve yönlendirmeler

- cPanel > **SSL/TLS Status**: `maxycell.com.tr` ve `www.maxycell.com.tr` satırlarını işaretleyip **Run AutoSSL** (ücretsiz). Adım 1'deki DNS yayılmadan çalışmaz; "DCV failed" hatası DNS'in henüz yayılmadığı anlamına gelir, birkaç saat sonra tekrar deneyin (AutoSSL günde bir de kendiliğinden dener). Sertifika çıkınca **Domains** ekranında **Force HTTPS Redirect** açın.
- Kök alan (`maxycell.com.tr`) için cPanel > **Redirects**: `https://www.maxycell.com.tr/` adresine **301** yönlendirme. (Uygulama da kök alan
  isteklerini www'ye yönlendirir, ama istek uygulamaya ulaşırsa.)

## 7. Doğrulama

```bash
npm run domain:check          # DNS, HTTPS, kök → www yönlendirmesi, sağlık raporu
npm run health -- https://www.maxycell.com.tr
```

Beklenen: `network.clientIpSource` değeri `x-forwarded-for` ya da `x-real-ip` olmalı (hız sınırı ziyaretçi adresine göre çalışır; "none" yazıyorsa `docs/guvenlik.md` "Ziyaretçi adresi" bölümüne bakın). Sipariş modu `store-api`, katalogda canlı bağlı ürünler, `orderCookieSecret` tanımlı, simülasyon kapalı.
Son olarak sitede bir **kapıda ödeme** test siparişi verin; mağazanın WooCommerce panelinde görünmeli (sonra iptal edin).

## 8. Güncelleme

Ayar dosyası (`runtime/.env.production.local`) `runtime` klasörünün içinde durur; klasörü silerseniz ayarlar da gider. Bu yüzden:

1. Bilgisayarda `npm run package:cpanel`.
2. File Manager → `maxycell/` içinde `runtime` klasörünün adını `runtime-eski` yapın.
3. Yeni `maxycell-cpanel.zip`'i `maxycell/` içine yükleyin → **Extract** (yeni `runtime` ve `app.js` gelir) → zip'i silin.
4. `runtime-eski/.env.production.local` dosyasını yeni `runtime/` klasörüne taşıyın (**Move**), izni 600 olsun.
5. Node.js ekranında **Restart**. Site düzgün açılınca `runtime-eski` klasörünü silin (sorun olursa adını geri `runtime` yapıp Restart edersiniz).

## Sorun giderme

| Belirti | Olası neden ve çözüm |
| --- | --- |
| 503 / "Incomplete response" | Uygulama açılamadı. Node.js ekranındaki log bağlantısına ya da `maxycell` klasöründeki `stderr.log` dosyasına bakın. |
| `Cannot find module './runtime/server.js'` | Zip yanlış katmana açıldı. `app.js` ile `runtime/` yan yana, `maxycell` klasörünün hemen içinde olmalı. |
| `Node.js 20.9.0 or higher is required` | Node.js ekranında sürümü 22 (en az 20.9) yapın, Restart. |
| Sayfalar açılıyor ama fiyatlar eski | Ortam değişkeninde `WOO_URL` eksik ya da dışarı HTTPS engelli. `npm run health` raporuna ve desteğe bakın. |
| Sipariş sayfası "bu sipariş burada açılamıyor" der | `ORDER_COOKIE_SECRET` eksik ya da uygulama yeniden başlayınca değişti. Sabit bir değer girili olmalı. |
| Görseller bozuk | `runtime/node_modules/@img` içinde `sharp-linux-x64` olmalı. Paketi `npm run package:cpanel` ile yeniden üretin. |
| Çok fazla istek (429) hataları | Hız sınırı IP başınadır. Sunucu gerçek ziyaretçi IP'sini `X-Forwarded-For` başlığıyla iletmiyorsa herkes tek IP görünür; destekten başlığı sorun. |

## Bilinen sınırlar

- Hız sınırı sunucu işlemi başına bellektedir (Redis yok). Tek işlem çalışan bu kurulumda yeterlidir.
- Karttan ödeme şu an mağazanın ödeme sayfasına yönlenir. Kendi iyzico anahtarlarınızı alınca `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL`
  değişkenlerini ekleyip Restart edin (ve mağazanın REST anahtarlarını `WOO_CONSUMER_KEY/SECRET` olarak girin).
- `NEXT_PUBLIC_*` değerleri (adres, kargo ücreti) pakete derleme sırasında gömülür: `deploy/production.env` dosyasını değiştirip paketi yeniden üretin.
- Yasal sayfalardaki şirket bilgileri (`COMPANY_*`) de derleme sırasında okunur: `.env.production.local` dosyasına yazıp paketi yeniden üretin.
