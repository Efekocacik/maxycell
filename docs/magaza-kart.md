# Kartlı ödeme (mağaza ödeme sayfası) ve fiyat

Bu belge **mağaza yönlendirmesi** modunu anlatır: kendi iyzico anahtarlarınız sitede tanımlı değilken kartlı ödeme, WooCommerce mağazasının
(iyzico eklentili) ödeme sayfasında alınır. Müşteri siteden sipariş verir, ardından mağazanın ödeme sayfasına yönlenir, 3D Secure ile öder.
Kapıda ödeme ve havale doğrudan bu sitede tamamlanır. Anahtarlar girilince site `hosted` moda geçer ve bu belgedeki sınırlar kalkar:
[kart-odeme.md](kart-odeme.md). Hangi modda olduğunuzu `npm run health` raporundaki `card` alanı söyler.

## Bilinmesi gereken iki şey

1. **Mağazanın iyzico eklentisi ödeme formunu tarayıcının mağazadaki sepetinden kurar.** Bu sitede sipariş sunucu tarafında verildiği için müşterinin
   mağazada sepeti yoktur. Bu yüzden ödeme adresine `add-to-cart` eklenir ve ürün mağaza sepetine konur. Tek URL tek ürün çeşidi ekleyebilir:
   **kartlı ödeme şimdilik tek çeşit ürünle (adet serbest) çalışır.** Sepette 2+ çeşit varsa site kartı kapatır, sipariş oluşturmaz ve kapıda
   ödemeyi önerir. Aşağıdaki "Çok ürünlü kart" bölümüyle bu sınır kalkar.
2. **Eklenti tutarı sipariş satırlarından değil, ürünün mağazadaki güncel fiyatından hesaplar** (ürün fiyatı × adet + kargo). Bu yüzden fiyat farkı
   (örn. +10 TL) **siteye değil mağazadaki ürün fiyatına** eklenmelidir. Siteye ayrı bir fark koyarsak ekranda 65 TL görünür, kart sayfası 55 TL ister.

## Fiyatlara +10 TL ekleme (mağazada, bir kez)

1. WordPress paneli → **Ürünler**. Arama kutusuna `Maxycell` yazın, ürünler listelensin.
2. Üstteki kutudan tüm ürünleri seçin (gerekirse "tüm ürünleri seç"), **Toplu işlemler → Düzenle → Uygula**.
3. **Fiyat** alanında "Mevcut fiyatı şu kadar artır (sabit tutar veya %)" seçip `10` yazın. İndirimli fiyat kullanıyorsanız **İndirimli fiyat** için de aynısını yapın. **Güncelle**.
4. Bitince siteyi açıp birkaç ürünün fiyatına bakın. Site fiyatları en geç 5 dakikada, yeni derlemede hemen yansıtır.

Mağazadaki bu ürünler mağazanın kendi sitesinde de +10 TL görünür. Fiyatı iki sitede ayırmak istiyorsanız Maxycell için ayrı ürünler açın.
Mağazada fiyat kuralları eklentisi (dinamik fiyatlandırma) varsa kural sonrası fiyat geçerlidir; site de ödeme sayfası da bunu kullanır.

## Çok ürünlü kart (isteğe bağlı, bir kez)

Mağazaya şu kodu ekleyin (**Code Snippets** ya da WPCode eklentisi ile; kod hata yaparsa eklenti onu kapatır, siteyi düşürmez). Kod, yalnızca bu siteden gelen
ve ödemesi bekleyen siparişlerin ödeme sayfası açıldığında mağaza sepetini siparişin içeriğiyle doldurur:

```php
add_action( 'template_redirect', function () {
	if ( ! function_exists( 'is_wc_endpoint_url' ) || ! is_wc_endpoint_url( 'order-pay' ) || ! WC()->cart ) {
		return;
	}
	$order = wc_get_order( absint( get_query_var( 'order-pay' ) ) );
	$key   = isset( $_GET['key'] ) ? sanitize_text_field( wp_unslash( $_GET['key'] ) ) : '';
	if ( ! $order || ! $order->needs_payment() || 'store-api' !== $order->get_created_via() || ! hash_equals( $order->get_order_key(), $key ) ) {
		return;
	}
	WC()->cart->empty_cart();
	foreach ( $order->get_items() as $item ) {
		WC()->cart->add_to_cart( $item->get_product_id(), $item->get_quantity(), $item->get_variation_id() );
	}
} );
```

Sonra hostingdeki ana klasörde duran `maxycell-ayarlar.env` dosyasına (ve bilgisayarınızdaki `.env.production.local` dosyasına, yeni paketlerde kaybolmasın) `STORE_CART_RESTORE=1` satırını ekleyip uygulamayı **Restart** edin; yeniden derleme gerekmez, değişken çalışırken okunur. **Bu kodu ben mağazada çalıştıramadım**; ekledikten sonra sepette iki çeşit ürünle kartlı bir test siparişi verip ödeme formunun
açıldığını ve tutarın doğru olduğunu kontrol edin, olmuyorsa `STORE_CART_RESTORE` değerini boş bırakın (site tek çeşit sınırına döner).

## Test siparişleri

Kartlı ödeme akışı denenirken mağazada "Ödeme bekliyor" durumunda siparişler kalır (adlarında `TEST SIPARISI-IPTAL` yazar). WooCommerce → Siparişler'den
bunları **İptal edildi** yapın. Ödeme alınmadığı için iade gerekmez. Test sırasında kartınızdan gerçekten çekim yaptıysanız iadeyi önce
iyzico panelinden yapın, ardından mağazada siparişi **İade edildi** / **İptal edildi** yapın (WooCommerce'in "İade" düğmesini kullanmayın); ayrıntı: [kart-odeme.md](kart-odeme.md).
