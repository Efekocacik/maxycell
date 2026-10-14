# Kendi sunucunda Docker ile yayın (maxycell.com.tr)

Bu yol, root erişimi olan bir **sunucu** içindir: Veridyen Bulut Sunucu ya da herhangi bir VPS. Paylaşımlı hostingte Docker çalışmaz;
oradaysanız [veridyen-kurulum.md](veridyen-kurulum.md) rehberini kullanın.

Sistem iki kapsayıcıdan oluşur: **app** (siteniz) ve **caddy** (ücretsiz HTTPS sertifikasını kendisi alıp yenileyen ters vekil).
Her şey tek komutla kalkar: `docker compose up -d --build`.

## Gerekenler

| Ne | Ayrıntı |
| --- | --- |
| Sunucu | Ubuntu 24.04 (ya da 22.04), en az **2 GB RAM** (derleme için; 4 GB rahat), 20 GB disk, genel IPv4 adresi |
| Portlar | 22 (SSH), 80 ve 443 açık olmalı. Sertifika için 80 şart. |
| Dosya | Bilgisayarınızdaki `.env.production.local` (mağaza adresi, gizli anahtarlar). Git'te yok, elle kopyalanır. |

## Veridyen'den sunucu almak

Veridyen sayfalarında (veridyen.com/sunucu/bulut-sunucu ve /pro-bulut-sunucu) gördüklerim:

- Planlar **gnCloud** (Intel Xeon) ve **pnCloud** (AMD EPYC); hepsi NVMe disk, VMware ESXi sanallaştırma.
- İşletim sistemi listesinde **Ubuntu** var; hangi sürüm olduğu (24.04 ya da 22.04) sayfada yazmıyor.
- Teslim süresi sipariş sonrası **1-24 saat**.
- En küçük gnCloud SR-4 (2 çekirdek, 8 GB RAM, 120 GB) sayfada **1.252,55 TL/ay** görünüyor; fiyat "/ay" yazıyor, ancak satın alma bağlantısı yıllık dönemi gösteriyor. Dönem fiyatını sipariş ekranında kontrol edin.
- Root/SSH erişimi, veri merkezi konumu ve iade koşulları sayfada **yazmıyor**.

Sipariş vermeden destekten (ticket/WhatsApp) şunları yazılı isteyin: "Ubuntu 24.04 kurulu teslim, root + SSH erişimi, genel IPv4,
80/443/22 portları açık, ilk 7 gün iade". Bu projeye **2 çekirdek / 4 GB RAM** yeter; 8 GB'lık plan fazlasıyla yeterli.
Bütçe önemliyse Veridyen'in daha küçük NVMe bulut sunucu planı (varsa) ya da başka bir VPS de aynı rehberle çalışır.

## Adım adım

**1. Sunucuya bağlanın ve Docker'ı kurun**

```bash
ssh root@SUNUCU_IP
curl -fsSL https://get.docker.com | sh
```

2 GB RAM'li sunucuda derleme sırasında bellek yetmeyebilir; önlem olarak 2 GB takas alanı ekleyin:

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

Güvenlik duvarı açıksa: `ufw allow 22,80,443/tcp`

**2. Projeyi indirin**

```bash
git clone https://github.com/Efekocacik/maxycell.git
cd maxycell
```

**3. Gizli dosyayı bilgisayarınızdan sunucuya kopyalayın** (kendi bilgisayarınızda, proje klasöründe)

```bash
scp .env.production.local root@SUNUCU_IP:~/maxycell/
```

Dosya yoksa `npm run package:cpanel` ilk çalıştığında üretir (içine `WOO_URL=...` satırını siz eklersiniz). Şu satırları içerir:
`WOO_URL`, `ORDER_COOKIE_SECRET`, `HEALTH_TOKEN`. İsterseniz `COMPANY_*` (yasal sayfa bilgileri) ve `MEMBERSHIP_WEBHOOK_URL` da ekleyin.
Sunucuda: `chmod 600 ~/maxycell/.env.production.local`

**4. Başlatın** (sunucuda, `~/maxycell` içinde)

```bash
docker compose up -d --build
```

İlk derleme 5-10 dakika sürer. Bitince `docker compose ps` iki kapsayıcıyı "running", app'i "healthy" göstermelidir.

**5. Alan adını sunucuya yönlendirin (Veridyen paneli)**

Veridyen, alan adınızda şu an **yapım aşaması sayfası** gösteriyor ve bu sayfa açıkken `maxycell.com.tr` ile `www.maxycell.com.tr`
için A kayıtlarının düzenlenmemesini söylüyor. Bu yüzden sıra şöyle:

1. Alan adı yönetim ekranında **yapım aşaması sayfasını kapatın** (ayarın adı panelde biraz farklı olabilir; bulamazsanız destekten isteyin).
2. **DNS Yönetimi**'nde iki **A kaydı** girin ya da değiştirin:

| Ad | Tür | Değer |
| --- | --- | --- |
| `@` (maxycell.com.tr) | A | SUNUCU_IP |
| `www` | A | SUNUCU_IP |

3. NS1, NS2, NS3, NS4 nameserver kayıtlarına ve e-posta (MX) kayıtlarına **dokunmayın**.

Kayıtlar dakikalar ile birkaç saat içinde yayılır. Yayılınca Caddy ilk istekte sertifikayı kendisi alır, ek bir şey yapmanız gerekmez.

**6. Doğrulayın** (kendi bilgisayarınızda)

```bash
npm run domain:check
npm run health -- https://www.maxycell.com.tr
```

Sağlık raporunda sipariş modu `store-api`, simülasyon kapalı, `orderCookieSecret` tanımlı olmalı. Sonra sitede bir **kapıda ödeme** test siparişi verin;
mağazanın WooCommerce panelinde görünmeli (sonra iptal edin).

## Güncelleme

Kodu değiştirip GitHub'a gönderdikten sonra sunucuda:

```bash
cd ~/maxycell && git pull && docker compose up -d --build
```

Kapsayıcı yeniden başlarken birkaç saniye kesinti olur. Privé kayıtları `appdata` biriminde durur, güncellemede silinmez.

Hangi değişiklik için **yeniden derleme** (`--build`) gerekir: `WOO_URL`, `COMPANY_*`, `NEXT_PUBLIC_*` ve kod. Yalnızca çalışma ayarlarını
(`ORDER_COOKIE_SECRET`, `MEMBERSHIP_WEBHOOK_URL`, iyzico anahtarları) değiştirdiyseniz `docker compose up -d` yeter.

## Yedek

Üyelik kayıtlarının yedeği:

```bash
docker run --rm -v maxycell_appdata:/data -v "$PWD":/yedek busybox tar czf /yedek/appdata.tgz -C /data .
```

## Sorun giderme

| Belirti | Çözüm |
| --- | --- |
| Tarayıcıda sertifika hatası ya da site açılmıyor | `docker compose logs caddy`. DNS henüz yayılmamış ya da 80/443 kapalı olabilir; düzelince Caddy kendiliğinden yeniden dener. |
| Derleme `Killed` ile bitiyor | Bellek yetmiyor: takas alanı ekleyin (adım 1) ya da sunucuyu büyütün. |
| 502 Bad Gateway | `docker compose logs app`. Uygulama açılamamıştır; çoğu zaman `.env.production.local` eksik ya da bozuktur. |
| `secret not found` hatası | `.env.production.local` dosyası `~/maxycell` klasöründe değil. Adım 3'ü tekrarlayın. |
| Fiyatlar eski | `WOO_URL` yanlış ya da sunucudan mağazaya HTTPS erişimi yok. `npm run health` raporuna bakın. |
| Çok fazla istek (429) | Hız sınırı IP başınadır. Caddy gerçek IP'yi iletir; yine olursa `docker compose logs caddy` ile kontrol edin. |

## Notlar

- Depo herkese açık olduğu için `git clone` parolasız çalışır. Depoyu özel yaparsanız sunucuda bir erişim anahtarı (deploy key) ya da jeton gerekir.
- İmaj Next.js'in "standalone" çıktısını kullanır, root olmayan kullanıcıyla çalışır ve gizli değerleri imaja yazmaz (derlemede BuildKit secret).
- Hız sınırı bellektedir (tek süreç). Birden çok kopya çalıştırırsanız ortak bir Redis gerekir.
