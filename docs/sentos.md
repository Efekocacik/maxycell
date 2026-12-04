# Siparişleri Sentos'a "Maxycell" kanalıyla düşürmek

Site siparişleri teknokalite'de açılır. Bu ek, aynı siparişleri Sentos'ta **ayrı bir "Maxycell" satış kanalı** olarak da gösterir:
ödenmiş ve kapıda ödemeli her sipariş Sentos'a **"Onay bekliyor"** durumunda düşer, mağazada iptal/iade edilen sipariş Sentos'ta da
iptal edilir ve stok geri eklenir. Varsayılan olarak **kapalıdır**.

> **Fotoğraftaki iyzico anahtarları burada kullanılmaz.** Sentos'un kendi anahtarı gerekir (aşağıda 1. adım). iyzico anahtarları
> teknokalite'nin iyzico hesabına aittir; iyzico bir hesabı tek alan adına bağlar, maxycell.com.tr'ye konamaz ([kart-odeme.md](kart-odeme.md) bölüm 1).

## Nasıl çalışır

| Ne zaman | Ne olur |
| --- | --- |
| Kapıda ödeme siparişi verildi | Sipariş mağazada "Hazırlanıyor" olur; site hemen (müşteriyi bekletmeden) Sentos'a yazar |
| Kart / havale siparişi ödendi | Mağazada "Hazırlanıyor" olunca zamanlanmış görev (10 dakikada bir) ya da panelden "Bekleyenleri şimdi gönder" yazar |
| Ödenmemiş, bekleyen, askıdaki sipariş | Gönderilmez (ödeme gelince gönderilir) |
| Gönderilmiş sipariş mağazada iptal/iade edildi, çöpe atıldı ya da silindi | Sentos'ta iptal edilir, stok geri eklenir (`add_stock`) |
| Gönderilmiş sipariş mağazanın sipariş listesinde görünmüyor | Tek tek okunur (çalışma başına en çok 10; en uzun süredir bakılmamış olan önce). Mağaza "böyle sipariş yok" derse ya da durumu çöp/iptal/iade/başarısız ise Sentos'ta iptal edilir. Başka bir durumdaysa (ör. kargo eklentisinin kendi "shipped" durumu) **iptal edilmez**, panelde "Bakılması gereken siparişler"de görünür ve günde bir kez yeniden okunur (sonradan çöpe atılır ya da silinirse iptal edilir). Bir sipariş okunamazsa o sipariş iptal edilmez ve okumalar o çalışmada durur; ondan önce okunanlar yine işlenir, son çalışma uyarıyla okunamayan siparişin numarasını yazar, o sipariş bir sonraki çalışmada sıranın sonuna geçer |
| Gönderilmiş sipariş mağazada iptal edildi ama Sentos'ta kendiliğinden iptal edilemiyor (Sentos sipariş numarası bilinmiyor ya da iptal 3 kez kabul edilmedi) | Panelde "Bakılması gereken siparişler"de kalır, mağazadan yeniden okunmaz; Sentos'ta elle iptal edin |
| Açılmadan önceki siparişler | **Gönderilmez** (çift kayıt olmasın diye; ilk açılıştan 10 dakika öncesine kadar) |

- Sipariş bilgisi **mağazadan okunur** (`WOO_ADMIN_KEY`): ürünler mağazanın stok koduyla (`KD-MAXY-…`, Sentos'un mağazaya gönderdiği kodlar),
  fiyat müşterinin ödediği tutarla gider. Sentos'ta sipariş kodu `MXY-<teknokalite sipariş no>`, notunda "teknokalite sipariş #…" yazar.
- Her sipariş **bir kez** gönderilir: sunucuda `DATA_DIR/sentos-orders.json` (yalnızca sipariş numaraları ve zamanlar, müşteri bilgisi yok)
  nelerin gittiğini tutar; aynı anda iki çalışma olmaz; Sentos aynı `order_id` ile ikinci siparişi kabul etmez.
- Bir sipariş Sentos'ta reddedilirse (ör. stok kodu Sentos'ta yok) 3 kez denenir, sonra panelde **"Gönderilemeyen siparişler"** listesinde
  nedeniyle görünür; onu Sentos'a elle girin.
- Sentos dakikada 12 yazma kabul eder; bir çalışma en çok 10 sipariş yazar, kalanlar sonraki çalışmada gider.
- Yalnızca sitenin ödeme sırasında kendi kaydına yazdığı siparişler gönderilir. Panelden **mağazadan aktarılan geçmiş siparişler**
  (Ayarlar → geçmiş siparişler) Sentos'a **hiçbir zaman** gönderilmez (daha önce yanıtı alınamamış bir gönderimi olsa bile yeniden denenmez).
- Neden sipariş listede yoksa hemen iptal edilmiyor: WooCommerce'in "tüm siparişler" listesi, bazı eklentilerin kendi durumlarını
  (ör. kargoya verildi) göstermeyebilir. Kargodaki bir siparişi Sentos'ta iptal etmek stoğu yanlışlıkla geri ekler; bu yüzden yalnızca
  mağazanın açık cevabıyla iptal edilir.

## 1. Sentos anahtarı (baban, bir kez)

1. Sentos paneli → **Hesabım** → API bilgileri: **API Key** ve **API Secret**. (Web Servis API, Premium ve üzeri pakette dahildir; altında
   ücretli eklentidir. Ekranda yoksa Sentos destek: 0850 346 27 70.)
2. Panel adresi: Sentos'a girerken tarayıcıda görünen adres, ör. `https://firmaadi.sentos.com.tr`.
3. Bu üç değeri **yalnızca** sunucudaki ayar dosyasına yazın (cPanel → File Manager → `/home/maxycell/maxycell-ayarlar.env` → Edit). WhatsApp'a,
   e-postaya, sohbete yazmayın:
   ```
   SENTOS_URL=https://firmaadi.sentos.com.tr
   SENTOS_API_KEY=…
   SENTOS_API_SECRET=…
   ```
4. `WOO_ADMIN_KEY` / `WOO_ADMIN_SECRET` da dosyada olmalı ([yonetim.md](yonetim.md) bölüm 2; Okuma izni yeterli).
5. Yeniden başlatın (`/home/maxycell/maxycell/tmp/restart.txt` dosyasına dokunun ya da Node.js ekranında Restart).

Panel → **Ayarlar → Sentos siparişleri**: "Bağlantı: Sentos anahtarı kabul etti" görünmeli. Sonra **Kanalı oluştur**: Sentos'ta
"Maxycell" satış kanalı (önek `MXY-`) açılır ya da varsa o seçilir.

## 2. Açmadan önce deneme (çift kayıt kontrolü)

Sentos teknokalite'den de sipariş çekiyor. Maxycell siparişleri teknokalite'de açıldığı için Sentos onları **zaten "teknokalite"
siparişi olarak** alıyor olabilir; o zaman ek gönderim aynı siparişi iki kez gösterir ve stoğu iki kez düşer. Bunu bir kez görün:

1. Siteden küçük bir **kapıda ödeme** siparişi verin (açıklamaya "TEST" yazın).
2. 15 dakika sonra Sentos'un sipariş ekranına bakın:
   - Sipariş **teknokalite kanalında görünmüyorsa**: ek gönderim güvenli. 3. adıma geçin.
   - **Görünüyorsa**: Sentos'a (0850 346 27 70) sorun: "WooCommerce bağlantısında hangi sipariş durumları aktarılıyor; `store-api`
     kaynaklı ya da notunda `[Onay: sözleşme` geçen siparişleri hariç tutabilir misiniz?" Hariç tutulamıyorsa ek gönderimi **açmayın**
     (siparişler Sentos'ta zaten var; yalnızca kanal adı teknokalite görünür).

     > **Not filtresi hakkında:** `[Onay: sözleşme` yazısını teknokalite'de bir müşteri de sipariş notuna yazabilir. Sentos bu
     > filtreyle böyle bir siparişi teknokalite'den almazsa, etkisi yalnızca **o tek siparişin** Sentos'taki stok düşüşüdür (site onu
     > Sentos'a göndermez; elle düzeltilir). Site tarafında bu yazı yalnızca panelin **geçmiş sipariş aktarımında** kullanılır ve
     > aktarılan siparişler Sentos'a **hiçbir zaman** gönderilmez.
3. Test siparişini teknokalite'de iptal edin.

## 3. Açmak

1. Ayar dosyasına `SENTOS_ORDER_PUSH=1` ekleyin, yeniden başlatın.
2. cPanel → **Cron Jobs** → her 10 dakikada bir (ödenen kart/havale siparişleri ve iptaller için):
   ```
   curl -fsS -X POST -H "Authorization: Bearer RECONCILE_TOKEN_DEGERI" https://www.maxycell.com.tr/api/sentos/sync > /dev/null
   ```
   Parola, ayar dosyasındaki `RECONCILE_TOKEN` (yoksa `HEALTH_TOKEN`) değeridir.
3. Bir kapıda ödeme siparişiyle deneyin: Sentos'ta **Maxycell** kanalında `MXY-…` koduyla "Onay bekliyor" görünmeli; stok bir kez düşmeli.
   Panel → Ayarlar → Sentos kartında "Gönderilen: 1".

## Kapatmak

`SENTOS_ORDER_PUSH=1` satırını silin ve yeniden başlatın. Sentos'a gönderilmiş siparişler orada kalır.

## Bilinen sınırlar (ilk gerçek siparişte doğrulanacak)

- Sentos API belgesinde ödeme yöntemi iki farklı biçimde yazıyor (`CASH_ON_DELIVERY` / `KAPIDAODEME/NAKIT`). Site birincisini gönderir;
  Sentos reddederse panelde nedeni görünür, kod tek yerden düzeltilir (`src/lib/sentosOrder.ts`).
- KDV oranı gönderilmez; Sentos ürün kartındaki oranı kullanır. Fiyat KDV dahil, müşterinin ödediği birim fiyattır.
- Kapıda ödeme bedeli `service_fee`, kargo `shipping_total` olarak gider.
