import type { Product } from "@/lib/types";

/** Transparent cut-outs (scripts/cutout.mjs); `-lg` is swapped for `-md` / `-sm` where smaller sizes are enough. */
const img = (slug: string) => ({
  front: `/products/${slug}/front-cut-lg.webp`,
  back: `/products/${slug}/back-cut-lg.webp`,
});

/**
 * Fiyatlar (KDV dahil, paket başına) 12 Ekim 2026'da ortak mağazadaki Maxycell listesinden alındı;
 * WooCommerce bağlandığında canlı fiyat bunları ezer. AG13 / AG10 / AG12 / AG9 / CR1632 o tarihte mağazada
 * yoktu: bunların fiyatları yer tutucudur. Mağazada ürünü olmayan model "Yakında" gösterilir (fiyat, teklif
 * ve arama indeksi olmadan, bkz. lib/catalog.ts), yani bu yer tutucu fiyatlar hiçbir yerde yayınlanmaz.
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
  highlights: [
    "Uzun raf ömrü",
    "Sabit 3V çıkış, düşük kendi kendine deşarj",
    "Çocuk güvenlikli, tek tek kesilebilen blister",
  ],
  description:
    extra.description ??
    `Maxycell ${model} lityum düğme pil, ${spec.mah} mAh kapasitesi ve 3V sabit çıkışıyla hassas elektroniklerde kesintisiz güç sağlar. 6'lı blister ambalajda, her göz ayrı ayrı kesilebilir.`,
  featured: extra.featured,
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
});

/**
 * Elle bağlama: yerel SKU -> mağaza ürün kimliği. Mağaza ürün başlığı düzenlenir ("Maxycell" ya da model kodu
 * silinir, adet değişir) ve ürün bağlantısını kaybederse, kimliği buraya yazmak adla eşleştirmeden önce devreye girer.
 * Mağaza SKU'ları (ASIN / barkod) bizimkilerle hiç eşleşmediği için bağlantıların hepsi başlıktan kurulur.
 * Boş bırakmak normaldir; /api/health raporu bağlanamayan SKU'ları ve sahipsiz mağaza başlıklarını gösterir.
 */
export const WOO_ID_OVERRIDES: Record<string, number> = {};

const seeds: Seed[] = [
  // ─── Lityum CR serisi ───────────────────────────────────────────────
  lithium("CR2032", 55, { d: 20, h: 3.2, mah: 220, g: 3 }, [
    "Araç anahtarı ve uzaktan kumanda",
    "Anakart (BIOS/CMOS)",
    "Mutfak ve banyo tartısı",
    "Fitness takip cihazı",
    "LED mum ve anahtarlık feneri",
  ], { featured: true, equivalents: ["DL2032", "ECR2032", "BR2032", "KCR2032"] }),
  lithium("CR2025", 119, { d: 20, h: 2.5, mah: 165, g: 2.5 }, [
    "Araç anahtarı",
    "Oyuncak ve el oyun konsolu",
    "Dijital termometre",
    "Kan şekeri ölçer",
  ], { featured: true, equivalents: ["DL2025", "ECR2025", "BR2025"] }),
  lithium("CR2450", 129, { d: 24.5, h: 5, mah: 600, g: 6.8 }, [
    "Akıllı ev sensörü",
    "Bluetooth takip cihazı",
    "Kalp atış hızı monitörü",
    "Kablosuz kapı zili",
  ], { featured: true, equivalents: ["DL2450", "ECR2450", "BR2450"] }),
  lithium("CR2430", 99, { d: 24.5, h: 3, mah: 290, g: 4.2 }, [
    "Akıllı saat",
    "Araç anahtarı (Volvo, BMW)",
    "Işıklı anahtarlık",
    "Tıbbi cihazlar",
  ], { equivalents: ["DL2430", "ECR2430", "BR2430"] }),
  lithium("CR1632", 99, { d: 16, h: 3.2, mah: 130, g: 1.8 }, [
    "Lastik basınç sensörü (TPMS)",
    "Araç anahtarı (Honda, Toyota)",
    "Bisiklet bilgisayarı",
  ], { equivalents: ["DL1632", "ECR1632", "BR1632"] }),
  lithium("CR1620", 89, { d: 16, h: 2, mah: 75, g: 1.2 }, [
    "Araç anahtarı",
    "Hesap makinesi",
    "Kalem fener",
  ], { equivalents: ["DL1620", "ECR1620", "BR1620"] }),
  lithium("CR1616", 99, { d: 16, h: 1.6, mah: 55, g: 1.1 }, [
    "Araç anahtarı (Honda, Mitsubishi)",
    "Dijital saat",
    "Oyun kartuşu hafızası",
  ], { equivalents: ["DL1616", "ECR1616", "BR1616"] }),
  lithium("CR1220", 85, { d: 12.5, h: 2, mah: 38, g: 0.8 }, [
    "Araç anahtarı",
    "Lazer işaretçi",
    "Küçük LED ışık",
    "Elektronik etiket",
  ], { equivalents: ["DL1220", "ECR1220", "BR1220"] }),

  // ─── Alkalin AG serisi ──────────────────────────────────────────────
  alkalineButton("AG13", 69, { d: 11.6, h: 5.4, mah: 140 }, ["LR44", "A76", "L1154"], [
    "Lazer işaretçi",
    "Dijital kumpas",
    "Oyuncak ve ışıklı aksesuar",
    "Termometre",
  ], { featured: true }),
  alkalineButton("AG10", 59, { d: 11.6, h: 3.1, mah: 70 }, ["LR1130", "389", "390", "LR54"], [
    "Kol saati",
    "Hesap makinesi",
    "Kalem fener",
  ], { featured: true }),
  alkalineButton("AG12", 59, { d: 11.6, h: 4.2, mah: 110 }, ["LR43", "386", "301"], [
    "Hesap makinesi",
    "Oyuncak",
    "Kamera flaşı",
  ]),
  alkalineButton("AG9", 59, { d: 9.5, h: 3.6, mah: 55 }, ["LR936", "394", "380"], [
    "Kol saati",
    "Küçük elektronik",
  ]),
  alkalineButton("AG7", 79, { d: 9.5, h: 2.7, mah: 45 }, ["LR927", "395", "399"], [
    "Kol saati",
    "Dijital termometre",
  ]),
  alkalineButton("AG6", 49, { d: 9.5, h: 2.1, mah: 25 }, ["LR921", "371", "370"], [
    "İnce kol saati",
    "Küçük sensör",
  ]),

  // ─── Özel boy alkalin ───────────────────────────────────────────────
  {
    model: "23A",
    sku: "MXC-23A-5",
    category: "ozel-alkalin",
    chemistry: "Alkalin",
    voltage: "12V",
    packSize: 5,
    price: 99,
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
    price: 99,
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
    price: 99,
    equivalents: ["N", "E90", "MN9100", "AM5", "910A"],
    spec: { diameterMm: 12, heightMm: 30.2, capacityMah: 800, weightG: 9, tempRange: TEMP_ALKALINE },
    uses: ["Bluetooth kulaklık", "Kalem fener", "Lazer işaretçi", "Kablosuz zil"],
    highlights: ["Yüksek 800 mAh kapasite", "Çocuk güvenlikli blister", "5'li blister ambalaj", "Uzun raf ömrü"],
    description:
      "Maxycell LR1 (N boy) 1.5V alkalin pil; yüksek kapasitesiyle fener ve kablosuz cihazlarda uzun kullanım süresi sunar. 5'li blister.",
  },
];

const chemistryLabel = (p: Seed) => (p.chemistry === "Lityum" ? "Lityum" : "Alkalin");

export const products: Product[] = seeds.map((s) => {
  const slug = s.slug ?? s.model.toLowerCase();
  return {
    ...s,
    id: slug,
    slug,
    name: s.name ?? `Maxycell ${s.model} ${s.voltage} ${chemistryLabel(s)} Pil · ${s.packSize}'li`,
    images: img(slug),
    inStock: true,
  };
});

export const getProduct = (slug: string) => products.find((p) => p.slug === slug);
export const getProductBySku = (sku: string) => products.find((p) => p.sku === sku);
export const productsInCategory = (category: string) => products.filter((p) => p.category === category);
export const featuredProducts = () => products.filter((p) => p.featured);
