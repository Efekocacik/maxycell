# Kartla ödeme: iyzico'nun güvenli sayfası (her sepet, siteye geri dönüş)

Kartla ödemenin iki yolu var. Hangisinin çalıştığını `/api/health` raporundaki `card` alanı gösterir.

| Mod | Ne zaman | Müşteri ne görür | Sınır |
| --- | --- | --- | --- |
| `hosted` (önerilen) | iyzico + WooCommerce REST anahtarları tanımlıysa | Ödemeyi **iyzico'nun** sayfasında yapar, sonra **Maxycell**'deki sipariş onayına döner | Yok: her sepet, her adet |
| mağaza yönlendirmesi | Anahtar yoksa (varsayılan) | Mağazanın (iş ortağı) ödeme sayfasına gider, onay orada | Kartla tek çeşit ürün (bkz. `docs/magaza-kart.md`) |

`hosted` modda kart bilgisi bu siteye hiç gelmez (iyzico'nun sayfasında girilir), para mağazanın iyzico hesabına yatar, sipariş mağazada
"ödeme bekliyor" olarak açılır, ödeme onaylanınca "hazırlanıyor + ödendi" olur. Tutar sipariş toplamıyla karşılaştırılır; eksik ödeme siparişi kapatmaz.

## Gerekli dört anahtar (bir kez)

**1. iyzico API anahtarları** (mağazanın iyzico hesabı): iyzico üye işyeri paneli → **Ayarlar → Firma Ayarları → API Anahtarları**:
`API Anahtarı` ve `Güvenlik Anahtarı`. iyzico hesabı bir web sitesine bağlı onaylanır; **maxycell.com.tr'yi hesaba ikinci site olarak ekletin**
(iyzico destek: "aynı şirket, ek alan adı"). Aksi hâlde iyzico ödemeleri risk incelemesine alabilir.

**2. WooCommerce REST anahtarları** (ödenen siparişi mağazada "ödendi" yapmak için): WordPress → **WooCommerce → Ayarlar → Gelişmiş → REST API →
Anahtar ekle**, açıklama `maxycell-site`, izin **Okuma/Yazma**. Ekranda bir kez görünen `ck_...` ve `cs_...` değerlerini kopyalayın.

## Anahtarları siteye verme (sohbete ya da e-postaya yazmayın)

Hostingde `maxycell/runtime/.env.production.local` dosyasını File Manager ile düzenleyip ekleyin, **ayrıca** bilgisayarınızdaki `.env.production.local`
dosyasına da ekleyin (sonraki paketlerde kaybolmasın):

```
IYZICO_API_KEY=...
IYZICO_SECRET_KEY=...
IYZICO_BASE_URL=https://api.iyzipay.com
WOO_CONSUMER_KEY=ck_...
WOO_CONSUMER_SECRET=cs_...
```

Sonra Setup Node.js App → **Restart**. Kontrol: `npm run health -- https://www.maxycell.com.tr` → `card: "hosted"`, `orders: "woocommerce"`, uyarı yok.
iyzico anahtarı olup REST anahtarı yoksa kart kapalı kalır (ödeme alınıp mağazada işaretlenemeyecek bir sipariş açılmasın diye).

## İlk gerçek deneme

En ucuz ürünle kendi kartınızla bir sipariş verin → iyzico sayfasında ödeyin → Maxycell'de "kartınızdan tahsil edildi" sayfası çıkmalı,
WooCommerce'te sipariş "Hazırlanıyor" ve ödendi görünmeli, iyzico panelinde işlem görünmeli. Sonra iyzico panelinden **iade** edip siparişi iptal edin.

## Test

`tests/unit/card-flow.test.ts`: sahte iyzico ve sahte WooCommerce sunucularıyla gerçek uç noktalar üzerinden tüm akış (sipariş, ödeme sayfası,
onay, eksik tutar reddi, reddedilen kart, çok ürünlü sepet).
