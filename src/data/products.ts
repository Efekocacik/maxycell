import type { Product } from "@/lib/types";
import { PACK_CARDS, PACK_PRICE_LADDER, withSuffix } from "@/lib/packs";

/** Transparent cut-outs (scripts/cutout.mjs); `-lg` is swapped for `-md` / `-sm` where smaller sizes are enough. */
const img = (slug: string) => ({
  front: `/products/${slug}/front-cut-lg.webp`,
  back: `/products/${slug}/back-cut-lg.webp`,
});

/**
 * Fiyatlar (KDV dahil, paket başına) 27 Kasım 2026'da teknokalite.com'daki Maxycell listesinden alındı (tek kart 90 TL,
 * 4LR44 140 TL; özel boyların çoklu kart paketleri 30 Kasım 2026, bkz. PACK_SEED_PRICES). Mağaza okunabildiği sürece
 * canlı fiyat bunları ezer; bunlar yalnızca mağaza hiç cevap vermemişken görünür. Mağazada ürünü olmayan model "Yakında"
 * gösterilir (fiyat, teklif ve arama indeksi olmadan, bkz. lib/catalog.ts).
 */
const TEMP_LITHIUM = "-30°C … +60°C";
const TEMP_ALKALINE = "-10°C … +50°C";

type Seed = Omit<Product, "id" | "slug" | "images" | "inStock" | "name"> & {
  name?: string;
  slug?: string;
};

const lithium = (
  model: string,
  price: number,
  spec: { d: number; h: number; mah: number; g?: number },
  uses: string[],
  extra: Partial<Seed> = {},
): Seed => ({
  model,
  sku: `MXC-${model}-6`,
  category: "lityum-dugme",
  chemistry: "Lityum",
  voltage: "3V",
  packSize: 6,
  price,
  equivalents: extra.equivalents ?? [],
  spec: {
    diameterMm: spec.d,
    heightMm: spec.h,
    capacityMah: spec.mah,
    weightG: spec.g,
    tempRange: TEMP_LITHIUM,
  },
  uses,
  // The packaging claims (child-resistant, cut-apart cells) are only made for cards someone has photographed: a model
  // shown with a drawn stand-in (representativeImage) states the pack size alone until its real photos arrive.
  highlights: [
    "Uzun raf ömrü",
    "Sabit 3V çıkış, düşük kendi kendine deşarj",
    extra.representativeImage ? "6'lı kart" : "Çocuk güvenlikli, tek tek kesilebilen blister",
  ],
  description:
    extra.description ??
    `Maxycell ${model} lityum düğme pil, ${spec.mah} mAh kapasitesi ve 3V sabit çıkışıyla hassas elektroniklerde kesintisiz güç sağlar. ${
      extra.representativeImage ? "6'lı kartta satılır." : "6'lı blister ambalajda, her göz ayrı ayrı kesilebilir."
    }`,
  featured: extra.featured,
  ...(extra.representativeImage ? { representativeImage: true } : {}),
});

const alkalineButton = (
  model: string,
  price: number,
  spec: { d: number; h: number; mah: number },
  equivalents: string[],
  uses: string[],
  extra: Partial<Seed> = {},
): Seed => ({
  model,
  sku: `MXC-${model}-12`,
  category: "alkalin-dugme",
  chemistry: "Alkalin",
  voltage: "1.5V",
  packSize: 12,
  price,
  equivalents,
  spec: {
    diameterMm: spec.d,
    heightMm: spec.h,
    capacityMah: spec.mah,
    tempRange: TEMP_ALKALINE,
  },
  uses,
  highlights: [
    "12'li ekonomik aile paketi",
    "Sızdırmaz paslanmaz çelik gövde",
    "Çocuk güvenlikli blister",
  ],
  description:
    extra.description ??
    `Maxycell ${model} (${equivalents[0]}) 1.5V alkalin düğme pil; saat, hesap makinesi ve küçük elektronikler için güvenilir güç. 12'li blister ambalaj.`,
  featured: extra.featured,
  ...(extra.representativeImage ? { representativeImage: true } : {}),
});

/**
 * Elle bağlama: yerel SKU -> mağaza ürün kimliği. Bir kimlik her şeyden önce devreye girer, mağaza SKU'su ya da başlık
 * ne derse desin.
 *
 * Bağlama sırası (lib/woocommerce.ts bindCatalog / matchRemote):
 *  1. buradaki kimlik;
 *  2. mağaza SKU'su: KD-MAXY-<MODEL>-<ADET> (ör. KD-MAXY-CR2450-12, KD-MAXY-23A-10) kendiliğinden MXC-<MODEL>-<ADET>
 *     ürününe bağlanır. Sentos panelinden bu SKU düzeniyle açılan yeni paket için buraya HİÇBİR ŞEY yazmak gerekmez;
 *  3. tek kartlar (MXC-<model>-6 / -12 / -5) başlıktan bağlanır; mağaza başlığı düzenlenir ve bağlantı koparsa kimliği
 *     buraya yazmak yeter.
 *
 * Çoklu kart paketleri (2–5 kart) başlıktan ASLA bağlanmaz: yalnızca buradaki kimlikle ya da KD-MAXY SKU'suyla. Mağaza
 * başlığı SKU'dan farklı bir adet söylüyorsa (ör. SKU …-12, başlık "18'li") ürün bağlanmaz ve /api/health raporunda
 * `storeSkuIssues` altında görünür. İkisi de olmayan paket seçicide "Yakında" görünür. Bir kimlik iki SKU'ya yazılamaz
 * (testte ve bağlarken denetlenir: ikinci SKU bağlanmaz, /api/health raporunda görünür).
 *
 * Mağaza bağlı değilken (yerel geliştirme, testler) yalnızca burada kimliği olan paketler satışta görünür; KD-MAXY
 * SKU'suyla bağlanan paketler mağaza cevap verince açılır.
 *
 * Kimlikler teknokalite.com Store API'sinden 27 Kasım 2026'da okundu (başlık, fiyat ve parça sayısı doğrulandı).
 */
export const WOO_ID_OVERRIDES: Record<string, number> = {
  // AG13 tek kart: başlık "Maxycell 12 x AG13 …", 3 kartlık "36'lı (3 Kart)" ürünü yerine hep bu bağlansın.
  "MXC-AG13-12": 8379,

  "MXC-CR2032-12": 10502, "MXC-CR2032-18": 10504, "MXC-CR2032-24": 10506, "MXC-CR2032-30": 10508,
  "MXC-CR2025-12": 10510, "MXC-CR2025-18": 10512, "MXC-CR2025-24": 10514, "MXC-CR2025-30": 10516,
  "MXC-CR2430-12": 10522, "MXC-CR2430-18": 10524, "MXC-CR2430-24": 10526, "MXC-CR2430-30": 10528,
  "MXC-CR1220-12": 10518, "MXC-CR1220-18": 10520,
  "MXC-CR1632-12": 8447, // başlık "Maxycell 12 adet 1632 …" (2 kart)

  "MXC-AG13-24": 8278, "MXC-AG13-36": 10530, "MXC-AG13-48": 8398, "MXC-AG13-60": 10498,
  "MXC-AG10-24": 10560, "MXC-AG10-36": 10562,
  "MXC-AG7-24": 10556, "MXC-AG7-36": 10558,
  "MXC-AG6-24": 10552, "MXC-AG6-36": 10554,

  // 27 Kasım 2026 listesinde (maxycell-eksik-piller PDF) eklenen modeller
  "MXC-CR927-6": 8329,
  "MXC-AG5-12": 9187, "MXC-AG5-24": 10548, "MXC-AG5-36": 10550,
  "MXC-AG4-12": 8949, "MXC-AG4-36": 10542, "MXC-AG4-48": 10544, "MXC-AG4-60": 10546, // tek kart başlığı "Maxycell 377 AG4 …"
  "MXC-AG3-12": 8956, "MXC-AG3-24": 8419, "MXC-AG3-36": 10536, "MXC-AG3-48": 10538, "MXC-AG3-60": 10540,
  "MXC-AG1-12": 9150, "MXC-AG1-36": 10532,
  "MXC-SET-CR2032-CR2025-CR2016-6": 9386, // "Maxycell CR2032 CR2025 CR2016 Karışık … – 6 Adet": karışık başlıklar adla bağlanmaz
  // CR2016 ve CR1225 tek kartları ile 27A + CR2430 seti mağazada yok: "Yakında" görünürler. CR1225'in eski ürünü (8970)
  // 30 Kasım 2026'da mağazadan kalkmıştı; yeniden eklenince başlığından ("Maxycell CR1225 … – 6 Adet") ya da
  // KD-MAXY-CR1225-6 SKU'suyla kendiliğinden bağlanır, başlık tutmazsa yeni kimliğini buraya yazın.
};

/**
 * Mağazada ürünü olmadığı bilinen tek seçenekler (tek kart ya da set; 30 Kasım 2026). Yalnızca mağaza bağlı değilken
 * (yerel geliştirme, testler, mağaza hiç cevap vermemişken) kullanılır: paketlenmiş katalog bunları da "Yakında" gösterir,
 * tıpkı kimliği olmayan paketler gibi. Mağaza cevap verdiğinde bu liste okunmaz: ürünü olmayan her şey zaten "Yakında"
 * olur, mağazaya eklenen ürün başlığından, KD-MAXY SKU'sundan ya da WOO_ID_OVERRIDES kimliğinden bağlanıp satışa açılır.
 * Ürün mağazaya eklenince buradan silin. Kimliği WOO_ID_OVERRIDES'ta olan bir SKU burada olamaz (testte denetlenir).
 */
export const NOT_ON_STORE: ReadonlySet<string> = new Set(["MXC-CR2016-6", "MXC-CR1225-6", "MXC-SET-27A-CR2430"]);

/**
 * Özel boyların (kartta 5 adet) 2–5 kartlık paket fiyatları (KDV dahil), teknokalite.com'da 30 Kasım 2026'da okundu.
 * CR ve AG paketleri PACK_PRICE_LADDER'ı kullanır. Paket mağazaya bağlandığında canlı fiyat bunları ezer.
 */
export const PACK_SEED_PRICES: Record<string, Record<number, number>> = {
  "23A": { 2: 175, 3: 265, 4: 355, 5: 445 },
  "27A": { 2: 180, 3: 270, 4: 360, 5: 450 },
  LR1: { 2: 190, 3: 280, 4: 370, 5: 460 },
  "4LR44": { 2: 220, 3: 310, 4: 400, 5: 490 },
};

/** Modeller whose photos are a drawn stand-in until the real Front/Back shots arrive (docs/gorseller.md). */
const REPRESENTATIVE = { representativeImage: true } as const;

const seeds: Seed[] = [
  // ─── Lityum CR serisi ───────────────────────────────────────────────
  lithium("CR2032", 90, { d: 20, h: 3.2, mah: 220, g: 3 }, [
    "Araç anahtarı ve uzaktan kumanda",
    "Anakart (BIOS/CMOS)",
    "Mutfak ve banyo tartısı",
    "Fitness takip cihazı",
    "LED mum ve anahtarlık feneri",
  ], { featured: true, equivalents: ["DL2032", "ECR2032", "BR2032", "KCR2032"] }),
  lithium("CR2025", 90, { d: 20, h: 2.5, mah: 165, g: 2.5 }, [
    "Araç anahtarı",
    "Oyuncak ve el oyun konsolu",
    "Dijital termometre",
    "Kan şekeri ölçer",
  ], { featured: true, equivalents: ["DL2025", "ECR2025", "BR2025"] }),
  lithium("CR2450", 90, { d: 24.5, h: 5, mah: 600, g: 6.8 }, [
    "Akıllı ev sensörü",
    "Bluetooth takip cihazı",
    "Kalp atış hızı monitörü",
    "Kablosuz kapı zili",
  ], { featured: true, equivalents: ["DL2450", "ECR2450", "BR2450"] }),
  lithium("CR2430", 90, { d: 24.5, h: 3, mah: 290, g: 4.2 }, [
    "Akıllı saat",
    "Araç anahtarı (Volvo, BMW)",
    "Işıklı anahtarlık",
    "Tıbbi cihazlar",
  ], { equivalents: ["DL2430", "ECR2430", "BR2430"] }),
  lithium("CR1632", 90, { d: 16, h: 3.2, mah: 130, g: 1.8 }, [
    "Lastik basınç sensörü (TPMS)",
    "Araç anahtarı (Honda, Toyota)",
    "Bisiklet bilgisayarı",
  ], { equivalents: ["DL1632", "ECR1632", "BR1632"] }),
  lithium("CR1620", 90, { d: 16, h: 2, mah: 75, g: 1.2 }, [
    "Araç anahtarı",
    "Hesap makinesi",
    "Kalem fener",
  ], { equivalents: ["DL1620", "ECR1620", "BR1620"] }),
  lithium("CR1616", 90, { d: 16, h: 1.6, mah: 55, g: 1.1 }, [
    "Araç anahtarı (Honda, Mitsubishi)",
    "Dijital saat",
    "Oyun kartuşu hafızası",
  ], { equivalents: ["DL1616", "ECR1616", "BR1616"] }),
  lithium("CR1220", 90, { d: 12.5, h: 2, mah: 38, g: 0.8 }, [
    "Araç anahtarı",
    "Lazer işaretçi",
    "Küçük LED ışık",
    "Elektronik etiket",
  ], { equivalents: ["DL1220", "ECR1220", "BR1220"] }),
  lithium("CR1225", 90, { d: 12.5, h: 2.5, mah: 48, g: 0.9 }, [
    "Araç anahtarı",
    "Hesap makinesi",
    "Küçük LED ışık",
  ], { equivalents: ["DL1225", "ECR1225", "BR1225"], ...REPRESENTATIVE }),
  lithium("CR2016", 90, { d: 20, h: 1.6, mah: 90, g: 1.8 }, [
    "Araç anahtarı ve uzaktan kumanda",
    "Kol saati",
    "Dijital tartı",
  ], { equivalents: ["DL2016", "ECR2016", "BR2016"], ...REPRESENTATIVE }),
  lithium("CR927", 90, { d: 9.5, h: 2.7, mah: 30, g: 0.6 }, [
    "LED balon ve ışıklı oyuncak",
    "Işıklı olta şamandırası",
    "Küçük LED ışık",
  ], { equivalents: ["DL927", "BR927", "ECR927"], ...REPRESENTATIVE }),

  // ─── Alkalin AG serisi ──────────────────────────────────────────────
  alkalineButton("AG13", 90, { d: 11.6, h: 5.4, mah: 140 }, ["LR44", "A76", "L1154"], [
    "Lazer işaretçi",
    "Dijital kumpas",
    "Oyuncak ve ışıklı aksesuar",
    "Termometre",
  ], { featured: true }),
  alkalineButton("AG10", 90, { d: 11.6, h: 3.1, mah: 70 }, ["LR1130", "389", "390", "LR54"], [
    "Kol saati",
    "Hesap makinesi",
    "Kalem fener",
  ], { featured: true }),
  alkalineButton("AG12", 90, { d: 11.6, h: 4.2, mah: 110 }, ["LR43", "386", "301"], [
    "Hesap makinesi",
    "Oyuncak",
    "Kamera flaşı",
  ]),
  alkalineButton("AG9", 90, { d: 9.5, h: 3.6, mah: 55 }, ["LR936", "394", "380"], [
    "Kol saati",
    "Küçük elektronik",
  ]),
  alkalineButton("AG7", 90, { d: 9.5, h: 2.7, mah: 45 }, ["LR927", "395", "399"], [
    "Kol saati",
    "Dijital termometre",
  ]),
  alkalineButton("AG6", 90, { d: 9.5, h: 2.1, mah: 25 }, ["LR921", "371", "370"], [
    "İnce kol saati",
    "Küçük sensör",
  ]),
  alkalineButton("AG5", 90, { d: 7.9, h: 5.4, mah: 45 }, ["LR754", "393", "309", "LR48"], [
    "Kol saati",
    "Oyuncak",
    "Lazer işaretçi",
  ], REPRESENTATIVE),
  alkalineButton("AG4", 90, { d: 6.8, h: 2.6, mah: 18 }, ["LR626", "377", "376", "LR66"], [
    "Kol saati",
    "Küçük elektronik",
  ], REPRESENTATIVE),
  alkalineButton("AG3", 90, { d: 7.9, h: 3.6, mah: 32 }, ["LR41", "392", "384", "LR736"], [
    "Dijital termometre",
    "Lazer işaretçi",
    "Oyuncak ve ışıklı aksesuar",
  ], REPRESENTATIVE),
  alkalineButton("AG1", 90, { d: 6.8, h: 2.1, mah: 13 }, ["LR621", "364", "363", "LR60"], [
    "İnce kol saati",
    "Küçük sensör",
  ], REPRESENTATIVE),

  // ─── Özel boy alkalin ───────────────────────────────────────────────
  {
    model: "23A",
    sku: "MXC-23A-5",
    category: "ozel-alkalin",
    chemistry: "Alkalin",
    voltage: "12V",
    packSize: 5,
    price: 90,
    equivalents: ["A23", "MN21", "V23GA", "L1028", "LRV08"],
    spec: { diameterMm: 10.3, heightMm: 28.5, capacityMah: 55, weightG: 8, tempRange: TEMP_ALKALINE },
    uses: ["Garaj kapısı kumandası", "Kablosuz kapı zili", "Alarm sensörü", "Araç alarm kumandası"],
    highlights: ["12V yüksek voltaj", "Çocuk güvenlikli blister", "5'li blister ambalaj", "Uzun raf ömrü"],
    description:
      "Maxycell 23A 12V alkalin pil; garaj kapısı kumandaları, kablosuz ziller ve alarm sistemleri için yüksek voltaj gerektiren uygulamalarda kararlı performans sunar. 5'li blister.",
    featured: true,
  },
  {
    model: "27A",
    sku: "MXC-27A-5",
    category: "ozel-alkalin",
    chemistry: "Alkalin",
    voltage: "12V",
    packSize: 5,
    price: 90,
    equivalents: ["A27", "MN27", "V27A", "L828", "GP27A"],
    spec: { diameterMm: 8, heightMm: 28.2, capacityMah: 22, weightG: 4.4, tempRange: TEMP_ALKALINE },
    uses: ["Araç alarm kumandası", "Kablosuz zil", "Sigara yakacağı", "Uzaktan kumanda"],
    highlights: ["12V kompakt gövde", "Çocuk güvenlikli blister", "5'li blister ambalaj", "Uzun raf ömrü"],
    description:
      "Maxycell 27A 12V alkalin pil; ince gövdesiyle araç alarmları ve uzaktan kumandalar için ideal. 5'li blister.",
  },
  {
    model: "4LR44",
    sku: "MXC-4LR44-5",
    category: "ozel-alkalin",
    chemistry: "Alkalin",
    voltage: "6V",
    packSize: 5,
    price: 140,
    equivalents: ["476A", "PX28A", "A544", "L1325", "4AG13"],
    spec: { diameterMm: 13, heightMm: 25.2, capacityMah: 150, weightG: 9.5, tempRange: TEMP_ALKALINE },
    uses: ["Köpek eğitim tasması", "Kamera ve pozometre", "Kızılötesi uzaktan kumanda", "Tıbbi test cihazı"],
    highlights: ["6V kararlı çıkış", "Çocuk güvenlikli blister", "5'li blister ambalaj", "Uzun raf ömrü"],
    description:
      "Maxycell 4LR44 6V alkalin pil; köpek tasmaları, klasik fotoğraf makineleri ve test cihazları için güvenilir güç. 5'li blister.",
  },
  {
    model: "LR1",
    sku: "MXC-LR1-5",
    category: "ozel-alkalin",
    chemistry: "Alkalin",
    voltage: "1.5V",
    packSize: 5,
    price: 90,
    equivalents: ["N", "E90", "MN9100", "AM5", "910A"],
    spec: { diameterMm: 12, heightMm: 30.2, capacityMah: 800, weightG: 9, tempRange: TEMP_ALKALINE },
    uses: ["Bluetooth kulaklık", "Kalem fener", "Lazer işaretçi", "Kablosuz zil"],
    highlights: ["Yüksek 800 mAh kapasite", "Çocuk güvenlikli blister", "5'li blister ambalaj", "Uzun raf ömrü"],
    description:
      "Maxycell LR1 (N boy) 1.5V alkalin pil; yüksek kapasitesiyle fener ve kablosuz cihazlarda uzun kullanım süresi sunar. 5'li blister.",
  },

  // ─── Karışık setler (tek seçenek, paket seçicisi yok) ────────────────
  // A set has no single capacity, size or equivalent code: the page lists `contents` model by model instead of `spec`
  // (kept only because every product carries one). No packaging claim until someone has seen the pack.
  {
    model: "CR2032 + CR2025 + CR2016",
    slug: "karisik-cr2032-cr2025-cr2016",
    sku: "MXC-SET-CR2032-CR2025-CR2016-6",
    name: "Maxycell CR2032 + CR2025 + CR2016 Karışık Set · 6'lı",
    category: "lityum-dugme",
    chemistry: "Lityum",
    voltage: "3V",
    packSize: 6,
    price: 90,
    equivalents: [],
    // The store's own description: "6 Adet (2+2+2) Karışık CR2032 CR2025 CR2016" (product 9386).
    contents: [
      { model: "CR2032", count: 2, chemistry: "Lityum", voltage: "3V", diameterMm: 20, heightMm: 3.2, capacityMah: 220 },
      { model: "CR2025", count: 2, chemistry: "Lityum", voltage: "3V", diameterMm: 20, heightMm: 2.5, capacityMah: 165 },
      { model: "CR2016", count: 2, chemistry: "Lityum", voltage: "3V", diameterMm: 20, heightMm: 1.6, capacityMah: 90 },
    ],
    spec: { diameterMm: 20, heightMm: 3.2, capacityMah: 220, tempRange: TEMP_LITHIUM },
    uses: ["Araç anahtarı ve uzaktan kumanda", "Anakart (BIOS/CMOS)", "Dijital tartı", "Evde yedek pil"],
    highlights: ["Üç yaygın boy tek pakette", "Her boydan 2 adet", "Sabit 3V çıkış"],
    description:
      "Maxycell karışık lityum düğme pil seti: 2 × CR2032, 2 × CR2025 ve 2 × CR2016, toplam 6 adet. Hangi boyun gerektiğini bilmediğinizde ya da evde yedek bulundurmak için. Üç modelin çapı aynıdır (20 mm), kalınlıkları farklıdır: 3,2 / 2,5 / 1,6 mm.",
    set: true,
    ...REPRESENTATIVE,
  },
  {
    model: "27A + CR2430",
    slug: "karisik-27a-cr2430",
    sku: "MXC-SET-27A-CR2430",
    name: "Maxycell 27A + CR2430 Karışık Set",
    // Half alkaline (27A), half lithium (CR2430): listed with the special sizes for the 27A, never labelled "Alkalin".
    category: "ozel-alkalin",
    chemistry: "Karışık",
    voltage: "12V / 3V",
    // Not on the store: nobody has confirmed the contents, so no count is shown (countUnknown). Placeholder only.
    packSize: 1,
    countUnknown: true,
    price: 90,
    equivalents: [],
    contents: [
      { model: "27A", chemistry: "Alkalin", voltage: "12V", diameterMm: 8, heightMm: 28.2, capacityMah: 22 },
      { model: "CR2430", chemistry: "Lityum", voltage: "3V", diameterMm: 24.5, heightMm: 3, capacityMah: 290 },
    ],
    spec: { diameterMm: 8, heightMm: 28.2, capacityMah: 22, tempRange: TEMP_ALKALINE },
    uses: ["Araç alarm kumandası", "Uzaktan kumanda"],
    highlights: ["Araç kumandaları için iki boy bir arada", "12V alkalin 27A ve 3V lityum CR2430"],
    description: "Maxycell 27A (12V alkalin) ve CR2430 (3V lityum) karışık set. İçerik ve adet bilgisi ürün satışa çıktığında burada yer alacak.",
    set: true,
    ...REPRESENTATIVE,
  },
];

/** Every model comes in 1–5 cards (CR 6, AG 12, the special sizes 5 pieces a card); a mixed set keeps its single option. */
const hasPacks = (s: Seed) => !s.set;

/** Every model, each as its single card (1 kart): the face of the model in every listing. */
export const products: Product[] = seeds.map((s) => {
  const slug = s.slug ?? s.model.toLowerCase();
  return {
    ...s,
    id: slug,
    slug,
    name: s.name ?? `Maxycell ${s.model} ${s.voltage} ${s.chemistry} Pil · ${withSuffix(s.packSize)}`,
    images: img(slug),
    inStock: true,
    ...(hasPacks(s) ? { group: slug, cards: 1, piecesPerCard: s.packSize } : {}),
  };
});

/**
 * 2–5 card packs of every model: own SKU (MXC-<model>-<pieces>), own store product (the store's KD-MAXY-<model>-<pieces>
 * SKU or a hand-set id in WOO_ID_OVERRIDES), the model's slug, photos and texts. Not listed on their own: the model page offers them in its pack selector.
 */
export const packProducts: Product[] = products
  .filter((p) => p.group)
  .flatMap((p) =>
    PACK_CARDS.filter((cards) => cards > 1).map((cards): Product => {
      const pieces = p.piecesPerCard! * cards;
      return {
        ...p,
        id: `${p.slug}-${cards}k`,
        sku: `MXC-${p.model}-${pieces}`,
        name: `Maxycell ${p.model} ${p.voltage} ${p.chemistry} Pil · ${cards} kart (${pieces} adet)`,
        packSize: pieces,
        cards,
        price: PACK_SEED_PRICES[p.model]?.[cards] ?? PACK_PRICE_LADDER[cards],
        featured: undefined,
      };
    }),
  );

/** Everything that can be put in a cart: the single cards (and sets) and the packs. */
export const allProducts: Product[] = [...products, ...packProducts];

/** The model (its 1-card face) by slug. */
export const getProduct = (slug: string) => products.find((p) => p.slug === slug);
/** Any sellable product, packs included. */
export const getProductBySku = (sku: string) => allProducts.find((p) => p.sku === sku);
/** All options of a model ordered by cards (just the model itself for a mixed set). */
export const packsOf = (slug: string) =>
  allProducts.filter((p) => p.slug === slug).sort((a, b) => (a.cards ?? 1) - (b.cards ?? 1));
export const productsInCategory = (category: string) => products.filter((p) => p.category === category);
export const featuredProducts = () => products.filter((p) => p.featured);
