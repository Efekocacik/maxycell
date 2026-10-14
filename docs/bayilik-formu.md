# Bayilik başvurularının size ulaşması

Başvurular `/api/bayilik` adresine düşer ve iki yere kaydedilir:

1. **Webhook** (`DEALER_WEBHOOK_URL`, boşsa `MEMBERSHIP_WEBHOOK_URL`): başvuru JSON olarak oraya gönderilir. En kolayı Google E-Tablolar.
2. **Sunucu dosyası** (`DATA_DIR/bayilik.json`): kendi sunucunuzda (Docker/VPS) kalıcıdır. Vercel'de disk geçicidir, orada webhook şart.

Webhook ve kalıcı klasör yoksa başvuru platform günlüğüne (log) yazılır; kaybolmaz ama aramak zordur. Forma ek olarak sayfada her zaman
**WhatsApp, telefon ve e-posta** düğmeleri durur, müşteri doğrudan size yazabilir.

## Google E-Tablolar + e-posta bildirimi (5 dakika)

1. https://sheets.new ile yeni bir tablo açın, adını "Maxycell Bayilik" yapın. İlk satıra başlıklar yazın:
   `Tarih | Ad Soyad | Firma | Telefon | E-posta | Şehir | İşletme | Aylık alım | Not`
2. **Uzantılar > Apps Script**'i açın, içindekini silip şunu yapıştırın (`BILDIRIM_EPOSTA` yerine kendi adresinizi yazın):

```js
const BILDIRIM_EPOSTA = "info@teknokalite.com";

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const sayfa = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  sayfa.appendRow([new Date(), d.name, d.company, d.phone, d.email, d.city, d.business, d.volume, d.note]);
  MailApp.sendEmail({
    to: BILDIRIM_EPOSTA,
    subject: "Yeni bayilik başvurusu: " + d.company,
    body: [d.name, d.company, d.phone, d.email, d.city, d.business, d.volume, d.note].join("\n"),
  });
  return ContentService.createTextOutput("ok");
}
```

3. **Dağıt > Yeni dağıtım > Web uygulaması**: "Şu kullanıcı olarak çalıştır: Ben", "Erişimi olan: Herkes". Dağıt'a basıp izinleri onaylayın, çıkan
   **Web uygulaması URL'sini** kopyalayın.
4. Bu adresi `DEALER_WEBHOOK_URL` olarak girin (Vercel ortam değişkeni ya da sunucudaki `.env.production.local`), uygulamayı yeniden başlatın.
5. Denemek için sitede formu doldurun: tabloya satır eklenir, e-posta gelir. `npm run health` raporunda `dealerStorage: webhook` görünür.

Adres gizli bir değer gibi saklanır (herkes bu adrese yazabilir). Forma yalnızca site üzerinden gelen istekler kabul edilir ve istek sayısı sınırlıdır.
