# Güvenlik: neler var, nasıl işletilir

Bu sayfa, sitede alınan önlemleri ve sizin (işletmeci olarak) düzenli yapmanız gerekenleri özetler.

## Sitede alınan önlemler

**Sipariş ve formlar**
- Her istek aynı siteden gelmeli (başka siteden sipariş verilemez), boyut sınırı ve IP başına hız sınırı var.
- Sahte sipariş seline karşı: aynı telefon saatte en çok 4, aynı e-posta 6 sipariş verebilir; tüm site için saatlik sigorta var (`ORDER_HOURLY_CAP`, varsayılan 200). Kapıda ödeme ödeme gerektirmediği için bu sınırlar önemlidir.
- Fiyat teklifi (`/api/quote`) mağazayı yormasın diye yalnızca bilinen il, ödeme yöntemi ve 5 haneli posta kodu kabul eder, kısa süreli önbellek ve genel dakika sınırı kullanır.
- Ad, adres ve notlardan görünmez/yön değiştiren karakterler ve `<` `>` işaretleri temizlenir; sepet 30 çeşitle, adet 99 ile sınırlıdır; il listeden seçilmelidir.
- Bayilik ve Privé kayıtları tek satırlık (JSONL) dosyaya eklenir (aynı anda gelen başvurular birbirini ezmez), dosya 8 MB'ta durur (disk doldurma saldırısı olmaz).
- Google E-Tablolar'a giden metinlerde `=`, `+`, `-`, `@` ile başlayanlar etkisizleştirilir (formül enjeksiyonu: tablonuza kötü formül yazdırılamaz).

**Ödeme**
- Kartlı ödeme mağazanın kendi ödeme sayfasında alınır; kart bilgisi bu sitede girilmez, saklanmaz, günlüğe yazılmaz.
- Ödeme sayfasına yönlendirme yalnızca mağazanın kendi adresine ya da ödeme sağlayıcının (iyzico) alan adına yapılır; başka adres gelirse yok sayılır.
- Sipariş onay sayfası, siparişi veren tarayıcıdaki imzalı (HMAC) ve httpOnly çerezle açılır; sipariş numarası tahmin edilerek başkasının bilgisi görülemez.
- Sitede kendi iyzico anahtarlarınız tanımlıysa: ödeme dönüşleri iyzico'nun kendi cevabıyla doğrulanır, tutar siparişle karşılaştırılır; doğrulanamayan "başarısız" çağrılar siparişi değiştirmez.

**Tarayıcı korumaları**
- Başlıklar: CSP (yalnızca kendi alan adı ve iyzico), HSTS, `X-Frame-Options: DENY`, `nosniff`, COOP `same-origin`, kısıtlı Permissions-Policy.
- Sayfaya gömülen yapılandırılmış veri (JSON-LD) `</script>` ile kaçışa karşı temizlenir. Görsel optimizasyonu başka sunuculardan dosya çekemez.

**Gizli bilgiler**
- Tüm gizli değerler tek yerde (`env.ts`) okunur ve tarayıcıya gömülemez. `NEXT_PUBLIC_` ile gizli değer tanımlanırsa kurallar hata verir.
- `npm run env:check -- --prod` ve `/api/health` (yalnızca `HEALTH_TOKEN` ile) şunları denetler: eksik/kısa/tahmin edilebilir sırlar, aynı değerin iki yerde kullanılması, dosya izinleri.
- Git'te ya da geçmişinde anahtar/parola yoktur (tarandı). `.env*` dosyaları git dışındadır.

## Ziyaretçi adresi (hız sınırı için)

Hız sınırları ziyaretçi adresine göre çalışır. Adres, sitenin önündeki sunucunun eklediği `X-Forwarded-For` başlığından **sağdan** okunur (istemcinin
gönderdiği sahte başlık işe yaramaz). Canlıya aldıktan sonra bir kez bakın:

```bash
npm run health -- https://www.maxycell.com.tr      # network.clientIpSource
```

- `x-forwarded-for` / `x-real-ip`: tamam.
- `none`: hosting adresi iletmiyor; site ziyaretçileri tarayıcı parmak iziyle ayırır (çalışır, ama kararlı bir IP kadar sağlam değildir).
- Önünüzde iki vekil varsa (örn. Cloudflare + sunucu) `TRUSTED_PROXY_HOPS=2` yazın.

## Sizin yapacaklarınız

| Ne zaman | Ne |
| --- | --- |
| Hosting kurulumunda | `.env.production.local` izni **600**; Node.js ekranında yalnızca site kullanıcısı erişsin |
| Her güncellemede | `git pull` + `npm audit --omit=dev` (üretim bağımlılıkları) ve `npm run package:cpanel` ile yeniden paketleyin |
| Ayda bir | WooCommerce'te şüpheli/sahte siparişleri kontrol edin; mağaza ve WordPress eklentilerini güncel tutun (saldırıların çoğu eski eklentilerden gelir) |
| Parola/anahtar sızdığından şüphelenirseniz | `ORDER_COOKIE_SECRET` ve `HEALTH_TOKEN` değerlerini yenileyin (`openssl rand -hex 32` / `-hex 24`). Eski sipariş onay çerezleri geçersiz olur; müşteriler siparişlerini mağaza e-postasından izler. WooCommerce REST anahtarı kullanıyorsanız onu da yenileyin |
| Hesaplarda | Veridyen, GitHub, Google ve WordPress hesaplarında iki adımlı doğrulamayı açın; GitHub'da `main` dalını korumalı yapın |

## Bilinen ve kabul edilen noktalar

- **CSP `'unsafe-inline'`:** Next.js sayfa etkileşimi için satır içi betik kullanır. Nonce'lu CSP tüm sayfaları dinamik yapıp hızı düşürür; bunun yerine tüm veri girişi yukarıdaki doğrulama ve çıkış temizliğiyle korunur.
- **Üretim bağımlılığı uyarıları (npm audit):** `iyzipay` paketinin altındaki `uuid`/`qs` için "orta" uyarı var. Yalnızca sitede kendi iyzico anahtarlarınız tanımlıysa yüklenir ve bu açıklar bizim girdilerimizle tetiklenemez. Yüksek uyarıların tamamı geliştirme araçlarındadır (eslint), canlıya girmez.
- **Hız sınırı bellektedir:** uygulama yeniden başlayınca sıfırlanır; tek süreç için yeterlidir. Çok sunuculu kurulumda ortak bir Redis gerekir.
- **Gerçek saldırı koruması sunucu/ağ katmanındadır:** DDoS ve işletim sistemi (kernel) saldırılarına karşı koruma Veridyen'in altyapısındadır; sitenin yapabileceği, saldırıyı yavaşlatmak ve zararı sınırlamaktır. Sunucu (Docker/VPS) alırsanız: `unattended-upgrades` açın, SSH'ta parola girişini kapatıp anahtar kullanın, yalnızca 22/80/443 portlarını açın (`docs/sunucu-docker.md`).
