# Bayilik başvurularının size ulaşması

Başvurular `/api/bayilik` adresine düşer ve iki yere kaydedilir:

1. **Webhook** (`DEALER_WEBHOOK_URL`, boşsa `MEMBERSHIP_WEBHOOK_URL`): başvuru JSON olarak oraya gönderilir. En kolayı Google E-Tablolar.
2. **Sunucu dosyası** (`DATA_DIR/bayilik.jsonl` (her satır bir başvuru)): Veridyen Node.js hostingde, Docker/VPS'te kalıcıdır (başvurular kaybolmaz). Vercel'de disk geçicidir, orada webhook şart. Webhook, kalıcılık için değil, **e-posta bildirimi ve tablo** için.

Webhook ve kalıcı klasör yoksa başvuru platform günlüğüne (log) yazılır; kaybolmaz ama aramak zordur. Forma ek olarak sayfada her zaman
**WhatsApp, telefon ve e-posta** düğmeleri durur, müşteri doğrudan size yazabilir.

## Google E-Tablolar + e-posta bildirimi (5 dakika)

1. https://sheets.new ile yeni bir tablo açın, adını "Maxycell Bayilik" yapın. İlk satıra başlıklar yazın:
   `Tarih | Ad Soyad | Firma | Telefon | E-posta | Şehir | İşletme | Aylık alım | Not`
2. **Uzantılar > Apps Script**'i açın, içindekini silip şunu yapıştırın (`BILDIRIM_EPOSTA` yerine kendi adresinizi yazın):

```js
const BILDIRIM_EPOSTA = "ornek@eposta.com";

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
4. Bu adresi `DEALER_WEBHOOK_URL` olarak girin ve uygulamayı yeniden başlatın:
   - **Veridyen Node.js hosting (cPanel):** File Manager > `maxycell/runtime/.env.production.local` dosyasını düzenleyip `DEALER_WEBHOOK_URL=https://script.google.com/macros/s/.../exec` satırını ekleyin, Node.js ekranında **Restart**. (Bilgisayarınızdaki `.env.production.local` dosyasına da ekleyin ki sonraki paketlerde kaybolmasın.)
   - Sunucu/Docker: aynı satır `~/maxycell/.env.production.local` içine, sonra `docker compose up -d`.
   - Vercel: Settings > Environment Variables, ardından Redeploy.
5. Denemek için sitede formu doldurun: tabloya satır eklenir, e-posta gelir. `npm run health` raporunda `dealerStorage: webhook` görünür.

Adres gizli bir değer gibi saklanır (herkes bu adrese yazabilir). Forma yalnızca site üzerinden gelen istekler kabul edilir ve istek sayısı sınırlıdır.
