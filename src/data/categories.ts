import type { Category } from "@/lib/types";

export const categories: Category[] = [
  {
    slug: "lityum-dugme",
    name: "Lityum Düğme Piller",
    shortName: "Lityum CR",
    tagline: "3V · Uzun raf ömrü · Geniş sıcaklık aralığı",
    description:
      "CR serisi 3V lityum düğme piller; araç anahtarları, anakartlar, tartılar, akıllı saatler ve tıbbi cihazlar için yüksek enerji yoğunluğu ve 10 yıla varan raf ömrü sunar.",
    accent: "blue",
    voltage: "3V",
  },
  {
    slug: "alkalin-dugme",
    name: "Alkalin Düğme Piller",
    shortName: "Alkalin AG",
    tagline: "1.5V · Cıva içermez · 12'li ekonomik paket",
    description:
      "AG serisi 1.5V alkalin düğme piller; kol saatleri, hesap makineleri, lazer işaretçiler, oyuncaklar ve küçük elektronikler için güvenilir ve ekonomik güç kaynağıdır.",
    accent: "red",
    voltage: "1.5V",
  },
  {
    slug: "ozel-alkalin",
    name: "Özel Boy Alkalin Piller",
    shortName: "Özel Boy",
    tagline: "12V · 6V · 1.5V · Kumanda ve alarm sistemleri",
    description:
      "23A, 27A, 4LR44 ve LR1 gibi özel ölçülü alkalin piller; garaj kapısı kumandaları, kablosuz zil ve alarm sensörleri, köpek tasmaları ve el fenerleri için tasarlanmıştır.",
    accent: "green",
    voltage: "12V / 6V / 1.5V",
  },
];

export const getCategory = (slug: string) => categories.find((c) => c.slug === slug);
