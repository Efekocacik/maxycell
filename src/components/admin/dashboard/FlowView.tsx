"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Boxes, Database, Pause, Play, RefreshCw, ShoppingCart, Store, Truck, UserRound, Warehouse } from "lucide-react";
import type { FlowData, FlowPrice } from "@/lib/adminPanelData";
import { PAYMENT_LABEL, statusLabel } from "@/lib/adminView";
import type { PaymentMethod } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { Card, CardTitle, ViewHead, E_OUT, fileV, useNowSeconds, useRefresh } from "@/components/ui/fernly-project-dashboard";

type State = "ok" | "warn" | "off";
const STATE_LABEL: Record<State, string> = { ok: "çalışıyor", warn: "dikkat", off: "izlenmiyor" };
const STATE_DOT: Record<State, string> = { ok: "bg-[var(--fy-600)] text-[var(--fy-600)]", warn: "bg-[#d68c14] text-[#d68c14]", off: "bg-[var(--fy-hatch)] text-[var(--fy-hatch)]" };

const CLOCK = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const DAYCLOCK = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const clock = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? CLOCK.format(new Date(iso)) : "-");
const label = (p: Pick<FlowPrice, "model" | "cards">) => `${p.model} · ${p.cards} kart`;

function Node({ icon, title, state, children, testId }: { icon: ReactNode; title: string; state: State; children: ReactNode; testId?: string }) {
  return (
    <div className="fy-node min-w-0 rounded-[18px] bg-card p-4" data-state={state} data-testid={testId}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[var(--fy-soft)] text-[var(--fy-text)]">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-[15.5px] font-semibold leading-tight">{title}</span>
          <span className="mt-0.5 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-muted-foreground">
            <span className={`h-2 w-2 rounded-full ${STATE_DOT[state]} ${state === "ok" ? "fy-pulse" : ""}`} />
            {STATE_LABEL[state]}
          </span>
        </span>
      </div>
      <div className="mt-3 grid gap-1 text-[13px] leading-[1.45] text-muted-foreground">{children}</div>
    </div>
  );
}

function Pipe({ state, text }: { state: State; text: string }) {
  return (
    <div className="fy-pipe" data-state={state} aria-hidden="true">
      <span className="rounded-full bg-panel px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground fy-pipe-text">{text}</span>
      <span className="fy-pipe-arrow rounded-full bg-panel p-1 text-muted-foreground">
        <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </div>
  );
}

const Fact = ({ k, v, testId }: { k: string; v: ReactNode; testId?: string }) => (
  <p className="flex items-baseline justify-between gap-3">
    <span>{k}</span>
    <b className="text-right font-semibold text-foreground" data-testid={testId}>
      {v}
    </b>
  </p>
);

interface FlowEvent {
  id: string;
  at: string;
  tone: "price" | "stock" | "order" | "store" | "info";
  text: string;
}
const EVENT_DOT: Record<FlowEvent["tone"], string> = { price: "#3b5bdb", stock: "#d68c14", order: "var(--fy-600)", store: "#7a4fd6", info: "var(--fy-hatch)" };
const LOG_KEY = "mxc-flow-log";
const SNAP_KEY = "mxc-flow-snap";

/** The store is not answering: no answer yet (bundled data), or failing while its last good answer is served. */
const storeDown = (d: FlowData) => d.store.source !== "store" || Boolean(d.store.failingSince);

interface Snap {
  datedAt?: string;
  source: string;
  down?: boolean;
  logged: number;
  lastId?: string;
  prices: Record<string, [number, boolean, boolean]>;
}
const snapOf = (d: FlowData): Snap => ({
  datedAt: d.store.datedAt,
  source: d.store.source,
  down: storeDown(d),
  logged: d.orders.logged,
  lastId: d.orders.last?.id,
  prices: Object.fromEntries(d.prices.map((p) => [p.sku, [p.price, p.inStock, p.bound]])),
});

/** What changed between two looks at the data, as log lines (newest first). */
function diff(prev: Snap, d: FlowData, at: string): FlowEvent[] {
  const out: FlowEvent[] = [];
  const ev = (tone: FlowEvent["tone"], text: string, k: string) => out.push({ id: `${at}:${k}`, at, tone, text });
  // `down` is missing from snapshots saved before it existed: fall back to the source then.
  const wasDown = prev.down ?? prev.source !== "store";
  if (wasDown !== storeDown(d)) ev("store", storeDown(d) ? "Mağazaya ulaşılamıyor: son bilinen fiyatlar gösteriliyor." : "Mağaza yeniden yanıt veriyor: fiyatlar canlı.", "src");
  if (d.store.datedAt && d.store.datedAt !== prev.datedAt) ev("store", `Mağazadan yeni ürün verisi alındı (${clock(d.store.datedAt)}).`, "dated");
  for (const p of d.prices) {
    const old = prev.prices[p.sku];
    if (!old) continue;
    const [price, inStock, bound] = old;
    if (Math.abs(price - p.price) > 0.009) ev("price", `${label(p)}: ${formatPrice(price)} → ${formatPrice(p.price)}`, `p:${p.sku}`);
    if (inStock !== p.inStock) ev("stock", `${label(p)}: ${p.inStock ? "stoğa girdi" : "stokta yok"}`, `s:${p.sku}`);
    if (bound !== p.bound) ev("store", `${label(p)}: ${p.bound ? "mağaza ürününe bağlandı, satışta" : "mağaza ürünü kayboldu, Yakında"}`, `b:${p.sku}`);
  }
  if (d.orders.last && d.orders.last.id !== prev.lastId) {
    const n = Math.max(1, d.orders.logged - prev.logged);
    ev("order", `Yeni sipariş #${d.orders.last.number} · ${formatPrice(d.orders.last.total)} · ${PAYMENT_LABEL[d.orders.last.payment as PaymentMethod] ?? d.orders.last.payment}${n > 1 ? ` (+${n - 1} sipariş daha)` : ""}`, "order");
  }
  return out;
}

const readJson = <T,>(k: string): T | undefined => {
  try {
    const v = window.sessionStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : undefined;
  } catch {
    return undefined;
  }
};
const writeJson = (k: string, v: unknown) => {
  try {
    window.sessionStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage off: the log just starts over on the next visit */
  }
};

const LIVE_EVERY = 15;

/**
 * Where the data comes from and where it goes, with the live figures of this very moment. "Canlı izle" re-reads the
 * server data every 15 s and writes what changed (prices, stock, bindings, new orders) into the log below.
 */
export default function FlowView({ data }: { data: FlowData }) {
  const { refresh } = useRefresh();
  const [live, setLive] = useState(true);
  const [left, setLeft] = useState(LIVE_EVERY);
  const [events, setEvents] = useState<FlowEvent[]>([]);
  const [lastCheck, setLastCheck] = useState(data.checkedAt);
  const [flash, setFlash] = useState<Record<string, number>>({});
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  const sec = useNowSeconds();
  const now = sec === null ? null : sec * 1000;
  const prev = useRef<Snap | null>(null);

  // Each new look at the data (first render, every refresh): compare with the last one and log the difference.
  useEffect(() => {
    const before = prev.current ?? readJson<Snap>(SNAP_KEY);
    const stored = prev.current ? undefined : readJson<FlowEvent[]>(LOG_KEY);
    const at = data.checkedAt;
    const found = before ? diff(before, data, at) : [];
    const first: FlowEvent[] = before
      ? []
      : [
          { id: `${at}:start`, at, tone: "info", text: `İzleme başladı. Mağaza: ${storeDown(data) ? "ulaşılamıyor" : "canlı"}, sipariş kaydı: ${data.orders.logged}.` },
        ];
    setEvents((cur) => {
      const base = stored ?? cur;
      const next = [...found, ...first, ...base].slice(0, 80);
      writeJson(LOG_KEY, next);
      return next;
    });
    if (found.length) {
      const stamp = Date.now();
      setFlash((f) => ({ ...f, ...Object.fromEntries(found.filter((e) => e.id.includes(":p:") || e.id.includes(":s:") || e.id.includes(":b:")).map((e) => [e.id.split(":").slice(-1)[0], stamp])) }));
    }
    prev.current = snapOf(data);
    writeJson(SNAP_KEY, prev.current);
    setLastCheck(at);
  }, [data]);

  useEffect(() => {
    if (!live) return;
    // The countdown lives in the timer's closure so refresh() runs from the timer, never inside a state updater.
    let n = LIVE_EVERY;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      n = n <= 1 ? LIVE_EVERY : n - 1;
      if (n === LIVE_EVERY) refresh();
      setLeft(n);
    }, 1000);
    return () => window.clearInterval(id);
  }, [live, refresh]);

  const s = data.store;
  const storeState: State = s.source === "store" ? (s.failingSince ? "warn" : "ok") : "warn";
  const age = s.datedAt && now ? Math.max(0, Math.round((now - Date.parse(s.datedAt)) / 1000)) : undefined;
  const ageText = age === undefined ? "-" : age < 120 ? `${age} sn` : `${Math.round(age / 60)} dk`;
  const keyState: State = !data.key.configured ? "off" : data.key.read === "denied" || data.key.read === "error" ? "warn" : "ok";
  const priceRows = useMemo(() => {
    const term = q.trim().toLocaleLowerCase("tr-TR");
    return data.prices.filter((p) => (all || p.cards === 1) && (!term || p.model.toLocaleLowerCase("tr-TR").includes(term) || p.sku.toLowerCase().includes(term)));
  }, [data.prices, all, q]);

  return (
    <>
      <ViewHead title="Veri akışı" sub="Fiyat ve stok: Sentos → teknokalite → Maxycell. Siparişler: Maxycell → teknokalite → Sentos. Canlı izleme açıkken değişiklikler aşağıdaki kayda düşer.">
        <motion.button
          type="button"
          aria-pressed={live}
          onClick={() => {
            setLeft(LIVE_EVERY);
            setLive((l) => !l);
          }}
          className={`fy-focus inline-flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-6 text-[15px] font-medium ${live ? "fy-primary" : "fy-ghost"}`}
          data-testid="flow-live"
        >
          {live ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}
          {live ? `Canlı izleniyor · ${left} sn` : "Canlı izle"}
        </motion.button>
        <motion.button type="button" onClick={refresh} className="fy-ghost fy-focus inline-flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-6 text-[15px] font-medium">
          <RefreshCw className="h-5 w-5" aria-hidden="true" />
          Şimdi yenile
        </motion.button>
      </ViewHead>

      <div className="grid gap-3 sm:gap-4">
        <Card label="Fiyat ve stok akışı" testId="flow-prices">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <CardTitle>1 · Fiyat ve stok</CardTitle>
            <span className="text-xs text-[var(--fy-faint)]">son kontrol {clock(lastCheck)}</span>
          </div>
          <div className="fy-lane mt-4">
            <Node icon={<Warehouse className="h-5 w-5" strokeWidth={1.8} />} title="Sentos" state="off" testId="node-sentos">
              <p>Fiyat ve stok burada değiştirilir; Sentos teknokalite&apos;deki ürünleri kendi bağlantısıyla günceller.</p>
              <p className="text-[12px] text-[var(--fy-faint)]">Bu ekrandan doğrudan izlenemez (Sentos API bağlı değil). Değişiklik bir sonraki adımda görünür.</p>
            </Node>
            <Pipe state="off" text="Sentos günceller" />
            <Node icon={<Store className="h-5 w-5" strokeWidth={1.8} />} title={`teknokalite${s.host ? "" : " (ayarsız)"}`} state={storeState} testId="node-store">
              <Fact k="Bağlantı" v={!storeDown(data) ? (s.mode === "woocommerce" ? "REST anahtarı" : "Store API (herkese açık)") : "yanıt yok"} />
              <Fact k="Maxycell modeli" v={`${s.models.bound} / ${s.models.total} bağlı`} testId="flow-models" />
              <Fact k="Paket (2–5 kart)" v={`${s.packs.bound} / ${s.packs.total} bağlı`} testId="flow-packs" />
              <Fact k="Bağlanmamış mağaza ürünü" v={s.unmatched.length} />
            </Node>
            <Pipe state={s.source === "store" ? "ok" : "warn"} text={`en geç ${s.refreshSeconds} sn`} />
            <Node icon={<Boxes className="h-5 w-5" strokeWidth={1.8} />} title="Maxycell sitesi" state={storeState} testId="node-site">
              <Fact k="Fiyatların yaşı" v={ageText} testId="flow-age" />
              <Fact k="Mağazanın verisi" v={clock(s.datedAt)} />
              <Fact k="Stokta model" v={`${s.models.inStock} / ${s.models.total}`} />
              <Fact k="Yakında (satışta değil)" v={s.comingSoon} />
              {s.failingSince ? <p className="text-[12px] font-semibold text-[var(--fy-amber)]">Mağaza {clock(s.failingSince)} itibarıyla yanıt vermiyor: son bilinen fiyatlar.</p> : null}
            </Node>
            <Pipe state={s.source === "store" ? "ok" : "warn"} text="müşteri görür" />
            <Node icon={<UserRound className="h-5 w-5" strokeWidth={1.8} />} title="Müşteri" state={s.source === "store" ? "ok" : "warn"}>
              <p>Sitede ve sepette gördüğü fiyat mağaza fiyatıdır; sipariş anında sunucu fiyatı mağazadan yeniden hesaplar.</p>
            </Node>
          </div>
        </Card>

        <Card label="Sipariş akışı" testId="flow-orders">
          <CardTitle>2 · Siparişler</CardTitle>
          <div className="fy-lane mt-4">
            <Node icon={<ShoppingCart className="h-5 w-5" strokeWidth={1.8} />} title="Müşteri ödemede" state="ok">
              <p>Kapıda ödeme ve havale sitede; kart ödemesi teknokalite&apos;nin iyzico sayfasında.</p>
            </Node>
            <Pipe state="ok" text="sipariş" />
            <Node icon={<Boxes className="h-5 w-5" strokeWidth={1.8} />} title="Maxycell sunucusu" state={data.orders.writable ? "ok" : "warn"} testId="node-api">
              <Fact k="Panel kaydı" v={`${data.orders.logged} sipariş`} testId="flow-logged" />
              <Fact k="Bugün" v={data.orders.today} />
              <Fact k="Kayıt dosyası" v={data.orders.writable ? "yazılabilir" : "YAZILAMIYOR"} />
              <p className="text-[12px] text-[var(--fy-faint)]">Kayıtlar {data.orders.retentionDays} gün saklanır.</p>
            </Node>
            <Pipe state={s.mode === "local" ? "warn" : "ok"} text="mağazada oluşur" />
            <Node icon={<Store className="h-5 w-5" strokeWidth={1.8} />} title="teknokalite siparişi" state={s.mode === "local" ? "warn" : "ok"}>
              <Fact k="Yöntem" v={s.mode === "store-api" ? "Store API" : s.mode === "woocommerce" ? "REST" : "yerel (mağaza yok)"} />
              <Fact k="Panel durumu okuyor mu" v={!data.key.configured ? "hayır (anahtar yok)" : data.key.read === "ok" ? "evet" : data.key.read === "denied" ? "anahtar reddedildi" : "bekleniyor"} />
              <Fact k="Butonlar" v={data.key.write ? "açık" : "kapalı"} />
            </Node>
            <Pipe state="off" text="Sentos çeker" />
            <Node icon={<Truck className="h-5 w-5" strokeWidth={1.8} />} title="Sentos" state="off">
              <p>Sentos siparişleri teknokalite&apos;den kendisi çeker; Maxycell siparişleri de babanızın Sentos ekranına böyle düşer.</p>
            </Node>
          </div>
          {data.orders.last ? (
            <p className="mt-4 rounded-[14px] bg-panel p-3 text-[13.5px] text-muted-foreground" data-testid="flow-last-order">
              Son sipariş:{" "}
              <Link href={`/yonetim/siparis/${data.orders.last.id}`} className="font-semibold text-foreground underline-offset-2 hover:underline">
                #{data.orders.last.number}
              </Link>{" "}
              · {DAYCLOCK.format(new Date(data.orders.last.createdAt))} · {formatPrice(data.orders.last.total)} · {PAYMENT_LABEL[data.orders.last.payment as PaymentMethod] ?? data.orders.last.payment} · {statusLabel(data.orders.last.status)}
            </p>
          ) : null}
          <p className="mt-2 text-xs text-[var(--fy-faint)]">
            Panel anahtarı: {keyState === "off" ? "tanımlı değil (durumlar sipariş anındaki kayıttan)" : keyState === "ok" ? "mağazadan güncel durum okunuyor" : "sorunlu: mağaza anahtarı kontrol edilmeli"}.
          </p>
        </Card>

        <div className="grid gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Card label="Canlı kayıt" className="flex flex-col" testId="flow-log">
            <div className="flex items-baseline justify-between gap-2">
              <CardTitle>Canlı kayıt</CardTitle>
              <button
                type="button"
                onClick={() => {
                  setEvents([]);
                  writeJson(LOG_KEY, []);
                }}
                className="fy-focus rounded-md text-[13px] font-semibold text-[var(--fy-text)] hover:underline"
              >
                Temizle
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--fy-faint)]">Mağaza verisi sunucuda en çok {s.refreshSeconds} sn tutulur; bir fiyat değişikliği genelde 1–2 dakikada buraya düşer.</p>
            <ol className="fy-scroll mt-3 grid max-h-[420px] content-start gap-1.5 overflow-y-auto pr-1" aria-live="polite">
              <AnimatePresence initial={false}>
                {events.map((e) => (
                  <motion.li key={e.id} layout initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: E_OUT }} className="grid grid-cols-[64px_1fr] gap-2 rounded-[12px] bg-panel px-3 py-2 text-[13px]">
                    <span className="font-semibold text-muted-foreground">{clock(e.at)}</span>
                    <span className="flex items-start gap-2">
                      <span aria-hidden="true" className="mt-[6px] h-2 w-2 flex-none rounded-full" style={{ background: EVENT_DOT[e.tone] }} />
                      {e.text}
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
              {events.length === 0 ? <li className="rounded-[12px] bg-panel px-3 py-3 text-[13px] text-[var(--fy-faint)]">Henüz değişiklik yok.</li> : null}
            </ol>
          </Card>

          <Card label="Sitedeki fiyatlar" testId="flow-price-table">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Sitedeki fiyatlar</CardTitle>
              <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-4 w-4 accent-[var(--fy-700)]" />
                paketler de
              </label>
            </div>
            <motion.div variants={fileV} className="mt-3">
              <label htmlFor="flow-q" className="sr-only">
                Model ara
              </label>
              <input
                id="flow-q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Model ara: CR2032, AG13…"
                className="h-10 w-full rounded-full border-0 bg-panel px-4 text-[14px] text-foreground outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_2px_var(--fy-600)]"
              />
            </motion.div>
            <div className="fy-scroll mt-3 max-h-[420px] overflow-y-auto">
              <table className="w-full text-[13.5px]">
                <thead className="sticky top-0 bg-card text-left text-[11.5px] uppercase tracking-[0.06em] text-[var(--fy-faint)]">
                  <tr>
                    <th className="py-2 pr-2 font-semibold">Ürün</th>
                    <th className="py-2 pr-2 text-right font-semibold">Fiyat</th>
                    <th className="py-2 pr-2 font-semibold">Stok</th>
                    <th className="py-2 font-semibold">Mağaza</th>
                  </tr>
                </thead>
                <tbody>
                  {priceRows.map((p) => (
                    <tr key={`${p.sku}:${flash[p.sku] ?? 0}`} className={`border-t border-border ${flash[p.sku] ? "fy-flash" : ""}`} data-sku={p.sku}>
                      <td className="py-2 pr-2">
                        <span className="font-medium">{p.model}</span>
                        <span className="text-[var(--fy-faint)]"> · {p.cards} kart</span>
                      </td>
                      <td className="whitespace-nowrap py-2 pr-2 text-right font-semibold">{p.bound ? formatPrice(p.price) : "-"}</td>
                      <td className="py-2 pr-2">{!p.bound ? <span className="text-[var(--fy-faint)]">Yakında</span> : p.inStock ? "var" : <span className="text-[var(--fy-rose)]">yok</span>}</td>
                      <td className="py-2 font-mono text-xs text-[var(--fy-faint)]">{p.wooId ? `#${p.wooId}` : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {priceRows.length === 0 ? <p className="py-4 text-center text-[13px] text-[var(--fy-faint)]">Eşleşen ürün yok.</p> : null}
            </div>
            <p className="mt-3 text-xs text-[var(--fy-faint)]">
              Fiyat mağazada değişince bu satır renklenir ve kayda yazılır. Ayrıntılı karşılaştırma:{" "}
              <Link href="/yonetim/fiyat" className="font-semibold text-[var(--fy-text)] underline-offset-2 hover:underline">
                Fiyat kontrol
              </Link>
              .
            </p>
          </Card>
        </div>

        <Card label="Veri kaynakları" className="text-[13px]">
          <CardTitle>Bu sayfadaki sayılar nereden geliyor?</CardTitle>
          <ul className="mt-3 grid gap-2 text-muted-foreground sm:grid-cols-2">
            <li className="flex gap-2.5">
              <Database className="mt-0.5 h-4 w-4 flex-none text-[var(--fy-text)]" aria-hidden="true" />
              Siparişler: sitenin kendi sipariş kaydı (her siparişte sunucu yazar); anahtar varsa durumlar teknokalite&apos;den güncellenir.
            </li>
            <li className="flex gap-2.5">
              <Store className="mt-0.5 h-4 w-4 flex-none text-[var(--fy-text)]" aria-hidden="true" />
              Fiyat ve stok: teknokalite&apos;nin ürün yanıtı (Maxycell ürünleri). &quot;Veri yaşı&quot;, mağazanın bu yanıtı ürettiği andan beri geçen süredir.
            </li>
          </ul>
        </Card>
      </div>
    </>
  );
}
