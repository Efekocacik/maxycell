import type { Metadata } from "next";
import { requirePageSession } from "@/lib/adminAuth";
import { istanbulDay } from "@/lib/adminView";
import { boardOrders } from "@/lib/adminDashboard";
import { panelRows } from "@/lib/adminPanelData";
import BoardView from "@/components/admin/dashboard/BoardView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sipariş panosu" };

export default async function Page() {
  await requirePageSession();
  const { rows, live } = await panelRows();
  const now = new Date();
  return <BoardView orders={boardOrders(rows, now)} today={istanbulDay(now.toISOString())} liveStatus={live} />;
}
