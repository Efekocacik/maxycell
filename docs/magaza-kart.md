# Kartlı ödeme (mağaza ödeme sayfası) ve fiyat

Bu belge **mağaza yönlendirmesi** modunu anlatır: kendi iyzico anahtarlarınız sitede tanımlı değilken kartlı ödeme, WooCommerce mağazasının
(iyzico eklentili) ödeme sayfasında alınır. Müşteri siteden sipariş verir, ardından mağazanın ödeme sayfasına yönlenir, 3D Secure ile öder.
Kapıda ödeme ve havale doğrudan bu sitede tamamlanır. Anahtarlar girilince site `hosted` moda geçer ve bu belgedeki sınırlar kalkar:
[kart-odeme.md](kart-odeme.md). Hangi modda olduğunuzu `npm run health` raporundaki `card` alanı söyler.

## Bilinmesi gereken iki şey

1. **Mağazanın iyzico eklentisi ödeme formunu tarayıcının mağazadaki sepetinden kurar.** Bu sitede sipariş sunucu tarafında verildiği için müşterinin
   mağazada sepeti yoktur. Bu yüzden site, siparişten hemen önce mağazada siparişin ürünleriyle birebir aynı ikinci bir sepet hazırlar ve ödeme
   adresine onun anahtarını ekler (`…/order-pay/<no>/?pay_for_order=true&key=…&session=…`). Mağaza bu adresle açılınca o sepeti müşterinin
   tarayıcısına yükler (müşterinin mağazada önceden duran sepeti varsa onun yerine geçer). **Kartla istenen sayıda çeşit ve adet ödenebilir;
   mağazaya kod eklemek gerekmez.** Ödeme sepeti hazırlanamazsa (ör. stok bitti) sipariş hiç oluşturulmaz, müşteri hatayı sitede görür.
   - Bu sepette yalnızca ürünler ile il/posta kodu bulunur; ad, adres, telefon ve e-posta konmaz. Anahtar adres çubuğunda durduğu için
     mağazadaki ölçüm kodları (Meta, Google, Clarity) onu görebilir; içinde kişisel veri olmadığından bir şey sızmaz.
   - Kargo tutarı bugün adresten bağımsız (120 TL sabit). Mağazada il ya da tutara göre değişen kargo kuralları kurulursa ödeme sayfasının
     kargosu sipariştekinden farklı çıkabilir; aşağıdaki tutar kontrolü bunu da yakalar.
   - Ödeme bağlantısı yaklaşık 48 saat geçerlidir. Daha sonra açılırsa mağaza sepeti boş görünür; müşteri siteden yeniden sipariş vermelidir.
2. **Eklenti tutarı sipariş satırlarından değil, ürünün mağazadaki güncel fiyatından hesaplar** (ürün fiyatı × adet + kargo). Bu yüzden fiyat farkı
   (örn. +10 TL) **siteye değil mağazadaki ürün fiyatına** eklenmelidir. Siteye ayrı bir fark koyarsak ekranda 65 TL görünür, kart sayfası 55 TL ister.

## Kartlı siparişi göndermeden önce tutarı kontrol edin (önemli)

Bu modda kart sayfasındaki tutarı mağazanın sepeti belirler, siparişin kendisi değil. Müşteri ödeme sayfasındayken mağazadaki sepeti
değiştirebilir (ör. adedi azaltabilir). Kötü niyetli biri 10 adetlik siparişi 1 adet fiyatına ödeyebilir ve mağaza siparişi yine "Hazırlanıyor"
yapar. Site bu modda iyzico'nun çektiği tutarı göremez, bu yüzden kontrolü siz yaparsınız:

- **Her kartlı siparişte, kargoya vermeden önce** iyzico panelinde (merchant.iyzipay.com → İşlemler) o siparişin ödemesini bulun.
  **Ödenen tutar = WooCommerce'teki sipariş toplamı** olmalı. Düşükse göndermeyin, müşteriyi arayın ya da iade edip iptal edin.
- **Kalıcı çözüm:** kendi iyzico anahtarlarınız ve mağazanın REST anahtarları ([kart-odeme.md](kart-odeme.md)). O modda ödeme iyzico'nun
  sayfasında siparişin tutarıyla açılır, site dönüşte iyzico'dan tutarı, para birimini ve sepeti doğrular. Eksik ödenen sipariş asla "ödendi" olmaz.

## Fiyatlara +10 TL ekleme (mağazada, bir kez)

1. WordPress paneli → **Ürünler**. Arama kutusuna `Maxycell` yazın, ürünler listelensin.
2. Üstteki kutudan tüm ürünleri seçin (gerekirse "tüm ürünleri seç"), **Toplu işlemler → Düzenle → Uygula**.
3. **Fiyat** alanında "Mevcut fiyatı şu kadar artır (sabit tutar veya %)" seçip `10` yazın. İndirimli fiyat kullanıyorsanız **İndirimli fiyat** için de aynısını yapın. **Güncelle**.
4. Bitince siteyi açıp birkaç ürünün fiyatına bakın. Site fiyatları en geç 5 dakikada, yeni derlemede hemen yansıtır.

Mağazadaki bu ürünler mağazanın kendi sitesinde de +10 TL görünür. Fiyatı iki sitede ayırmak istiyorsanız Maxycell için ayrı ürünler açın.
Mağazada fiyat kuralları eklentisi (dinamik fiyatlandırma) varsa kural sonrası fiyat geçerlidir; site de ödeme sayfası da bunu kullanır.

## Çok ürünlü kart

Ek bir şey gerekmez (bkz. yukarıdaki 1. madde). Eskiden önerilen mağaza kodu ve `STORE_CART_RESTORE` ayarı artık kullanılmıyor; mağazaya eklendiyse
zararı yoktur, ayar dosyasında kaldıysa site onu yok sayar.

## Test siparişleri

Kartlı ödeme akışı denenirken mağazada "Ödeme bekliyor" durumunda siparişler kalır (adlarında `TEST SIPARISI-IPTAL` yazar). WooCommerce → Siparişler'den
bunları **İptal edildi** yapın. Ödeme alınmadığı için iade gerekmez. Test sırasında kartınızdan gerçekten çekim yaptıysanız iadeyi önce
iyzico panelinden yapın, ardından mağazada siparişi **İade edildi** / **İptal edildi** yapın (WooCommerce'in "İade" düğmesini kullanmayın); ayrıntı: [kart-odeme.md](kart-odeme.md).
