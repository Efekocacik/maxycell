import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/adminAuth";
import { LIST_KEYS, ORDERS_PATH } from "@/lib/adminView";
import { buildOverview } from "@/lib/adminDashboard";
import { panelCatalog, panelRows } from "@/lib/adminPanelData";
import { storeCapability } from "@/lib/wooAdmin";
import { STORE_REVALIDATE_SECONDS } from "@/lib/woocommerce";
import { env } from "@/lib/env";
import { StoreBanner } from "@/components/admin/AdminChrome";
import OverviewView from "@/components/admin/dashboard/OverviewView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Özet" };

/**
 * The owner's first screen: today, the last 7 and 30 days, the next thing to do, the newest orders, the to-do figures,
 * how the last 30 days' orders stand and how old the prices on the site are. Computed from the same data as the order
 * list (the site's order log, with the store's live status when a key can read) and the store's product answer.
 */
export default async function Page({ searchParams }: PageProps<"/yonetim">) {
  await requirePageSession();
  // The list used to live here: an old bookmark with list filters (/yonetim?durum=…) goes on to the list.
  const sp = await searchParams;
  if (LIST_KEYS.some((k) => sp[k] !== undefined)) {
    const q = new URLSearchParams();
    for (const k of LIST_KEYS) {
      const v = sp[k];
      const one = Array.isArray(v) ? v[0] : v;
      if (one) q.set(k, one);
    }
    redirect(q.toString() ? `${ORDERS_PATH}?${q}` : ORDERS_PATH);
  }

  const [{ rows, live }, { all, report, fromStore, live: storeLive, datedAt }] = await Promise.all([panelRows(), panelCatalog()]);
  return (
    <OverviewView
      data={buildOverview(rows)}
      catalog={{ comingSoon: all.filter((p) => !p.wooId && p.comingSoon).length, unbound: report.unmatchedStoreProducts.length, fromStore }}
      store={{ datedAt, host: env.wooUrl ? new URL(env.wooUrl).host : undefined, refreshSeconds: STORE_REVALIDATE_SECONDS, live: storeLive }}
      liveStatus={live}
      banner={<StoreBanner cap={storeCapability()} compact />}
    />
  );
}
