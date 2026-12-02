import type { Metadata } from "next";
import { requirePageSession } from "@/lib/adminAuth";
import { istanbulDay } from "@/lib/adminView";
import { toDashOrder } from "@/lib/adminDashboard";
import { panelRows } from "@/lib/adminPanelData";
import CalendarView from "@/components/admin/dashboard/CalendarView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Takvim" };

export default async function Page() {
  await requirePageSession();
  const { rows } = await panelRows();
  return <CalendarView orders={rows.map(toDashOrder)} today={istanbulDay(new Date().toISOString())} />;
}
