# Sipariş ekranı (/yonetim)

Mağaza sahibinin siparişleri tek ekranda görmesi için: `https://www.maxycell.com.tr/yonetim`.
Ayarlanmadıkça bu adres **yoktur** (404 verir); arama motorlarına kapalıdır (`noindex`, robots.txt), hiçbir yerden bağlantı verilmez.

Ekran sitenin kendisinden ayrı, kendi çerçevesi olan bir yönetim panelidir: mağazanın üst menüsü, sepeti, alt bilgisi, açılış animasyonu
burada **görünmez**. Bilgisayarda solda bir menü (Maxycell logosu + "Yönetim", Özet, Siparişler, Fiyat kontrol; en altta giriş yapan e-posta ve
**Çıkış**), telefonda üstte logo + Çıkış, altta üç sekmeli bir çubuk vardır. Giriş sayfası (`/yonetim/giris`) düz zemin üzerinde tek bir karttır.
Sekme başlıkları "… · Maxycell Yönetim" olarak görünür.

Bölümler:

- **Özet** (`/yonetim`, girişten sonra açılan sayfa): bugün, son 7 gün ve son 30 gün için sipariş sayısı ve ciro (Türkiye saatine göre takvim günü,
  bugün dahil; ciro listedeki kuralla: hazırlanan, tamamlanan ve ödemesi alınan siparişler). "Yapılacaklar": **kargolanacak** (Hazırlanıyor),
  **havale bekleyen** (Beklemede), **kart ödemesi doğrulanmamış** kart siparişleri ve fiyat kontrolündeki **"Yakında"** (satışta olmayan) ürün kodu
  sayısı ile mağazada olup siteye bağlanmamış Maxycell ürünü sayısı. Her kutu ilgili süzülmüş listeyi açar. Altta son 5 sipariş. Mağaza anahtarı
  yoksa üstte kısa bir sarı not görünür.
- **Siparişler** (`/yonetim/siparisler`): sitede verilen her sipariş, en yenisi üstte, sayfada 25. Durum, ödeme yöntemi (kapıda nakit / kapıda kart / kart / havale),
  tarih aralığı ve arama (sipariş no, ad, telefon) ile süzülür. Üstte süzülen siparişlerin sayısı ve cirosu (hazırlanan, tamamlanan ve ödemesi alınan).
  Her durumun kendi rengi vardır: sarı = ödeme bekleniyor, turuncu = beklemede (havale), mavi = hazırlanıyor, yeşil = tamamlandı, gri = iptal,
  mor = iade, kırmızı = başarısız; mağazaya özel başka bir durum çizgili rozetle ve mağazadaki adıyla gösterilir. Ödemesi doğrulanmamış kart
  siparişlerinin satırı solda sarı çizgiyle işaretlidir. Bir siparişe tıklayınca (`/yonetim/siparis/<no>`) ürünler, tutarlar, müşteri, adres,
  sipariş notu ve geçmiş açılır. Eski `/yonetim?durum=…` gibi süzgeçli yer imleri aynı süzgeçle bu listeye yönlenir.
- **Fiyat kontrol** (`/yonetim/fiyat`): sitedeki her ürün kodu (SKU) için sitenin kendi kayıtlı fiyatı, mağazanın (teknokalite) fiyatı, mağazaya bağlı mı / "Yakında" mı
  ve stok. Farklı fiyatlar kırmızı. Altta mağazada olup sitede karşılığı olmayan Maxycell ürünleri. Sentos için yer ayrıldı (Sentos API bilgileri
  şu an çalışmadığı için bağlı değil).

## Bilgiler nereden geliyor?

1. **Sitenin kendi sipariş kaydı** (anahtar gerekmez): her sipariş verildiği anda `DATA_DIR/admin-orders.jsonl` dosyasına bir satır yazılır
   (sipariş no, tarih, ödeme yöntemi, o anki durum, tutarlar, ürünler, müşteri adı/telefon/e-posta, adres, not). Dosya yalnızca sunucu
   kullanıcısının okuyabileceği izinle (600) tutulur. Bu kayıt sipariş cevabı gönderildikten sonra yazılır: yazılamazsa sipariş yine alınır,
   yalnızca sunucu günlüğüne `[order-log]` satırı düşer.
2. **Mağaza anahtarı** (isteğe bağlı, aşağıda): varsa güncel durum, kart ödemesinin alınıp alınmadığı, kargo satırı, mağaza notları ve butonlar.

Anahtar yoksa Özet, Siparişler ve sipariş sayfalarının üstünde sarı bir not görünür: durumlar siparişin **verildiği andaki** durumdur ve kartla ödemelerde "Ödeme: bilinmiyor" yazar
(kart ödemesi teknokalite'nin kendi iyzico sayfasında yapılır; site sonucu öğrenmez).

## 1. Babanın hesabını açmak (bir kez)

Bilgisayarda (Mac), proje klasöründe:

```bash
npm run admin:sifre
```

E-postayı, sonra şifreyi iki kez sorar (en az 10 karakter; yazarken ekranda hiçbir şey görünmez). Çıktı **tek satırdır**:

```
ADMIN_USERS=baba@ornek.com:scrypt.16384.8.1.….…
```

Şifre hiçbir yere yazılmaz; satırda yalnızca şifreden türetilmiş, geri çevrilemeyen bir özet (scrypt) vardır. Şifreyi babanıza ayrıca söyleyin.

Bir de oturum anahtarı gerekir (bir kez, kimseyle paylaşmayın):

```bash
openssl rand -hex 32
```

Sonra hostta:

1. cPanel → **File Manager** → ana klasör (`/home/KULLANICI`) → `maxycell-ayarlar.env` → sağ tık **Edit**.
2. En alta iki satır ekleyin:
   ```
   ADMIN_USERS=<npm run admin:sifre çıktısındaki değer>
   ADMIN_SESSION_SECRET=<openssl çıktısı>
   ```
   Birden çok kişi: `ADMIN_USERS=kisi1@…:scrypt…,kisi2@…:scrypt…` (virgülle, boşluksuz). `ADMIN_SESSION_SECRET` diğer
   parolalardan (`ORDER_COOKIE_SECRET`, `HEALTH_TOKEN`, …) **farklı** olmalı; aynıysa ekran açılmaz.
3. Kaydedin. Dosyanın izni **600** kalmalı.
4. Uygulamayı yeniden başlatın: File Manager → `maxycell/tmp/` klasöründe `restart.txt` dosyasını oluşturun ya da açıp kaydedin
   (klasör yoksa oluşturun). Uygulama bir sonraki ziyarette yeniden başlar. (cPanel → Setup Node.js App → **Restart** de aynı işi yapar.)
5. `https://www.maxycell.com.tr/yonetim` → giriş.

Şifre unutulursa ya da değiştirilecekse 1. adımı tekrarlayıp `ADMIN_USERS` satırını değiştirin ve yeniden başlatın: o kişinin açık oturumları
kendiliğinden kapanır. Birini çıkarmak için kaydını silin. `ADMIN_SESSION_SECRET` değişirse herkesin oturumu kapanır.

Güvenlik:

- Oturum 12 saat sürer (sonra yeniden giriş), çerez yalnızca bu sitede ve yalnızca `/yonetim` altında gönderilir.
- 15 dakikada 5 hatalı denemeden sonra o e-posta ve o adres 15 dakika kilitlenir. Her deneme şifre kontrolü başlamadan sayılır: aynı anda
  gönderilen onlarca deneme de e-posta başına en çok 5 şifre kontrolü alır, gerisi kilide takılır. Doğru şifre e-postanın sayacını sıfırlar;
  adresin sayacı silinmez (o adres başka e-postaları deniyor olabilir), yalnızca bu başarılı giriş ona hata olarak yazılmaz.
- **Tanınan cihaz:** her başarılı girişte tarayıcıya ayrıca 180 gün geçerli, imzalı bir çerez (`mxc_admin_device`) bırakılır. Yalnızca giriş
  isteğiyle gönderilir, oturum yerine geçmez, **Çıkış** onu silmez. Bu tarayıcıdan aynı e-postayla yapılan giriş e-posta ve adres kilidine takılmaz:
  e-postayı bilen ya da aynı tarayıcı türünü taklit eden biri yanlış şifre deneyerek babanızı dışarıda bırakamaz. Bu tarayıcıdaki hatalı
  denemeler yalnızca cihazın kendi sayacına yazılır (yine 5 hatada 15 dakika; çerez imzalı olduğu için uydurulamaz); aşağıdaki genel sınır
  bu tarayıcı için de geçerlidir. Bu tarayıcıdan başarılı
  giriş yalnızca cihazın sayacını sıfırlar, e-postanınkine dokunmaz: babanız girdi diye e-postayı deneyen yabancılar yeni deneme hakkı
  kazanmaz. Şifre değişince o kişinin bütün cihaz çerezleri kendiliğinden geçersiz olur (`ADMIN_SESSION_SECRET` değişince herkesinki);
  sonraki başarılı girişte yenisi verilir.
- **Saldırı sürerken yeni tarayıcıdan giriş:** biri babanızın e-postasıyla durmadan yanlış şifre denerse ya da birçok adresten deneme seli
  gönderirse, tanınan cihaz çerezi **olmayan** bir tarayıcıdan (başka telefon ya da bilgisayar, verileri silinmiş tarayıcı, **şifre
  değiştikten sonraki ilk giriş**) yapılan giriş, sel sürdüğü sürece reddedilebilir: saldırgan e-posta kilidini her 15 dakikada yeniden
  doldurur, genel sınırı her dakika. 15 dakika beklemek yetmeyebilir; bu tarayıcılar ancak sel durunca girebilir. Daha önce giriş yapılmış
  tarayıcı bu sırada da kendi sayacı ve kendi genel sınırıyla girer. Bu yüzden: babanızın kullandığı tarayıcıda en az bir kez giriş
  yapılmış olsun ve şifreyi bir saldırı sürerken değiştirmeyin (değişiklik bütün cihaz çerezlerini geçersiz kılar; o anda hiçbir tarayıcı
  tanınmaz).
- **Genel sınır:** bütün site için dakikada en çok 30 şifre kontrolü yapılır (tanınan cihazlara ayrıca dakikada 10). Yalnızca gerçekten şifre
  kontrolüne gelen istekler sayılır (kilitli ya da boş denemeler sayılmaz, sınıra takılan deneme de adrese ya da e-postaya hata olarak
  yazılmaz). Sınır dolunca giriş "Çok fazla giriş denemesi; birkaç dakika sonra tekrar deneyin." der; sel sürüyorsa birkaç dakika sonra da
  aynı yanıt gelebilir (yukarıya bakın). Şifre kontrolü sunucunun ana işini bekletmeden arka planda yapılır: farklı adreslerden gelen bir
  deneme seli mağazayı yavaşlatamaz.
- **Denetim kaydı:** her giriş, çıkış ve işlem `DATA_DIR/admin-audit.jsonl` dosyasına yazılır (kim, ne zaman, hangi sipariş, ne yaptı, sonuç;
  şifre asla). Dosya 20 MB'a ulaşınca `admin-audit.1.jsonl` adını alır (eskisinin yerine) ve yeni dosya başlar: kayıt hiç durmaz, en çok iki
  dosya tutulur. Yabancıların istediği kadar üretebildiği giriş satırları (kilide ya da genel sınıra takılan denemeler, sahip olmayan bir
  e-postayla hatalı girişler) türü başına dakikada en çok bir kez yazılır; satırdaki `suppressed` arada yazılmayanların sayısıdır. Dakikası
  dolmuş ama henüz yazılmamış bir sayı, sonra yazılan ilk satırla (türü ne olursa olsun) `"summary": true` olan ayrı bir özet satırı olarak
  düşer: saldırı dursa da son sayı kaybolmaz. Özet satırı kendi başına bir deneme değildir, yalnızca o türden kaç satırın yazılmadığını
  söyler. Başarılı girişler, sahibin e-postasıyla hatalı denemeler, çıkışlar, sipariş işlemleri, aktarımlar ve Sentos olayları her zaman
  yazılır. Dosya yazılamazsa satırlar sunucu günlüğüne `[admin-audit]` ile düşer (dakikada en çok 30).
- `npm run health` raporunda `admin.enabled` ekranın açık olup olmadığını gösterir.

## 2. Mağaza anahtarı (isteğe bağlı: güncel durum ve butonlar)

teknokalite.com yönetim paneli:

1. **WooCommerce → Ayarlar → Gelişmiş → REST API → Anahtar ekle**.
2. Açıklama: `Maxycell yönetim ekranı`. Kullanıcı: mağaza yöneticisi.
3. İzin:
   - **Okuma**: yalnızca güncel durum, ödeme bilgisi, mağaza notları. Butonlar çıkmaz.
   - **Okuma/Yazma**: ayrıca butonlar (aşağıda).
4. **API anahtarı oluştur**. Çıkan `ck_…` ve `cs_…` değerlerini **yalnızca** ayar dosyasına yazın (e-postaya, sohbete, başka dosyaya değil):
   ```
   WOO_ADMIN_KEY=ck_…
   WOO_ADMIN_SECRET=cs_…
   WOO_ADMIN_WRITE=1        # yalnızca Okuma/Yazma anahtarında, butonları açar
   ```
5. Yeniden başlatın (yukarıdaki `restart.txt`).

Bu anahtar **yalnızca bu ekranda** kullanılır. Ödeme ve sipariş verme akışını değiştirmez: site siparişleri yine teknokalite'ye herkese açık
Store API ile verir, kartla ödeme yine teknokalite'nin kendi ödeme sayfasındadır. (Ödeme akışını değiştiren anahtarlar `WOO_CONSUMER_KEY/SECRET`'tir;
onlara dokunmayın.)

Yalnızca Okuma izinli bir anahtarla `WOO_ADMIN_WRITE=1` yazılırsa ilk işlemde mağaza "izin yok" der; ekran bunu görür, butonları kapatır ve
"anahtar yalnızca okuma izinli" yazar. Anahtarı iptal etmek için aynı ekrandan (REST API) **İptal et**.

Sipariş sayfasındaki **teknokalite'de aç** bağlantısı siparişi mağaza panelinde açar (mağaza yeni sipariş ekranını, HPOS, kullanıyorsa yanındaki
"yeni sipariş ekranı" bağlantısını kullanın). Panelde oturum açık olmalıdır.

### Geçmiş siparişleri panele almak (bir kez)

Panelin kendi kaydı bu sürümle başlar; daha önce siteden verilmiş siparişler için anahtar eklendikten sonra **Ayarlar → Geçmiş
siparişler → Mağazadan aktar**'a basın. teknokalite'deki siparişler okunur (mağazada hiçbir şey değişmez) ve **bu siteden** gelenler
alınır. Site siparişleri sipariş notundaki sözleşme onayı satırından (`[Onay: sözleşme …]`; REST siparişlerinde ayrıca `_maxycell_channel`
alanından) tanınır. Bu satır yalnızca bir nottur: teknokalite'de sipariş veren bir müşteri aynı metni not alanına kendisi de yazabilir, o
zaman o sipariş de panele alınır. Bu yüzden aktarılan siparişler yalnızca panelde gösterilir, **Sentos'a hiçbir zaman gönderilmez**. Panelde
zaten olan siparişler atlanır, tekrar basmak güvenlidir. Bir seferde en çok 3.000 sipariş taranır; fazlası varsa düğme "Kalanları aktar" olur.
Saklama süresi (365 gün) aktarılan kayıtlar için de geçerlidir; her aktarım `admin-audit.jsonl`'a yalnızca sayılarla yazılır.

## 3. Butonlar ne yapar?

Butonlar yalnızca Okuma/Yazma anahtarı ve `WOO_ADMIN_WRITE=1` ile, yalnızca uygun durumdaki siparişlerde görünür. Her biri önce "emin misiniz?" sorar.
Sayfa açıldıktan sonra sipariş başka yerden (mağaza paneli, **Sentos**, başka bir sekme) değiştiyse işlem **yapılmaz**: "durum değişmiş, sayfayı
yenileyin" uyarısı çıkar. Aynı tıklama iki kez gitse de işlem bir kez yapılır. Her işlem mağazadaki siparişe gizli bir not olarak da yazılır:
`[Maxycell yönetim] <e-posta>: <işlem>`.

| Buton | Hangi siparişte | Ne olur |
| --- | --- | --- |
| **Hazırlanıyor** | Kapıda ödeme, "Ödeme bekleniyor" ya da "Beklemede" | Durum *Hazırlanıyor* (processing). |
| **Havale ödemesi alındı** | Havale/EFT, "Beklemede" | Para hesaba geçtiyse basın: durum *Hazırlanıyor*. |
| **Kargoya verildi** | "Hazırlanıyor" | Kargo firması (Yurtiçi, Aras, MNG, PTT, Sürat, DHL, UPS, Diğer) ve takip numarası istenir. Müşteriye firma + takip numarası (bilinen firmalarda takip bağlantısı) içeren bir **müşteri notu** gider (WooCommerce bunu e-postayla iletir), durum *Tamamlandı* (completed) olur. |
| **İptal et** | "Ödeme bekleniyor", "Beklemede", "Hazırlanıyor", "Başarısız" | Neden istenir; durum *İptal edildi*. **Para iadesi yapmaz**: kartla ödenmiş bir siparişin iadesini iyzico panelinden yapın. |

Kartla verilmiş ama ödemesi görünmeyen siparişte "Hazırlanıyor" butonu bilerek yoktur (ödenmemiş bir siparişi yanlışlıkla göndermemek için).

Not: Sentos da aynı siparişlerin durumunu değiştirebilir. Bir işlemden önce sayfayı yenileyip güncel durumu görün.

Kargo takip bağlantıları `src/lib/adminActions.ts` içindeki tek tabloda; ilk gerçek gönderide bağlantının açıldığını bir kez kontrol edin.

## 4. KVKK

- Sipariş kaydı (`admin-orders.jsonl`) kişisel veri içerir (ad, telefon, e-posta, adres). Yalnızca bu ekran için tutulur, dosya izni 600'dür,
  `DATA_DIR` web'den erişilemeyen bir klasördedir.
- **365 günden eski kayıtlar** bir sonraki siparişte dosyadan kendiliğinden silinir (veri en aza indirme). Yasal saklama (fatura, 10 yıl) teknokalite /
  muhasebe tarafındadır, bu dosyada değil. Gizlilik metninde bu süre belirtildi.
- Siparişi mağazada açan sipariş anahtarı (order key) ve kart bilgisi bu dosyaya hiç yazılmaz.
- Denetim kaydında (`admin-audit.jsonl` ve bir önceki `admin-audit.1.jsonl`) müşteri verisi yoktur; giriş denemelerinde ziyaretçi IP adresi vardır.
- Dosyaları bilgisayara indirmeyin, e-postayla göndermeyin.

## Ayarlar özeti

| Değişken | Zorunlu mu | Ne |
| --- | --- | --- |
| `ADMIN_USERS` | Ekranı açmak için | `e-posta:scrypt…` kayıtları, virgülle. `npm run admin:sifre` üretir. |
| `ADMIN_SESSION_SECRET` | `ADMIN_USERS` varsa | En az 32 karakter, diğer parolalardan farklı. `openssl rand -hex 32`. |
| `WOO_ADMIN_KEY`, `WOO_ADMIN_SECRET` | Hayır | Yalnızca bu ekran için WooCommerce REST anahtarı. |
| `WOO_ADMIN_WRITE` | Hayır | `1` = butonlar açık (Okuma/Yazma anahtarı gerekir). |
| `DATA_DIR` | Canlıda zaten var | Sipariş ve denetim kayıtlarının klasörü (uygulama klasörünün dışında). |

`npm run env:check -- --prod` bu ayarları da denetler (eksik oturum anahtarı, aynı parola iki yerde, bozuk `ADMIN_USERS` satırı).
