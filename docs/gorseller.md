# Ürün görselleri: parlaklık, kontrast, canlılık

Tüm pil görselleri (`public/products/<model>/{front,back}[-cut]-{lg,md,sm}.webp`) siteye bu dosyalardan gelir: açılış ekranı, ana sayfa,
kartlar, ürün sayfası, sepet, altbilgi ve WooCommerce senkronu hep aynı dosyaları okur. Görünüm **dosyaların içinde** işlenmiştir; dosya adları,
piksel boyutları ve saydamlık aynı kaldığı için hiçbir ekran/animasyon bundan etkilenmez.

## Yeniden işleme

```bash
node scripts/enhance-images.mjs                     # özgün fotoğraflardan (.image-originals/) public/products/ içine
node scripts/enhance-images.mjs --out /tmp/onizleme  # önce başka klasöre yazıp bakmak için
node scripts/enhance-images.mjs --models cr2032      # yalnızca bu modeller
node scripts/enhance-images.mjs --restore            # özgün (işlenmemiş) görselleri geri koy
node scripts/render-og.mjs                           # paylaşım görselini (public/og-image.png) yeniden üret
```

- Betik her zaman **özgün** fotoğraflardan başlar (`.image-originals/`, git'e girmez, ilk çalıştırmada oluşur); iki kez çalıştırmak iki kez parlatmaz.
- Özgünler git geçmişinde de durur (commit `550713c`); `.image-originals/` silinirse `git show 550713c:public/products/<model>/<dosya>` ile geri alınır.
- Görünümü `scripts/enhance-images.mjs` içindeki `LOOK` bölümünden ayarlayın: `contrast` (S eğrisi), `gamma` (1'in altı = daha parlak),
  `vibrance`/`saturation` (renk canlılığı), `whiteBalance` (kartın beyazını nötrleme), `sharpen` (netlik). Gri/beyaz alanlar renklendirilmez.
- Yeni ürün fotoğrafı eklerseniz önce `scripts/process-images.mjs` ve `scripts/cutout.mjs` ile kesip boyutlandırın, sonra bu betiği çalıştırın.
- `tests/unit/images.test.ts` her ürünün 12 dosyasının yerinde, saydam ve aynı oranda olduğunu denetler.
