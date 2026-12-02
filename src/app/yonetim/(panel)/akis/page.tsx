import type { Metadata } from "next";
import { requirePageSession } from "@/lib/adminAuth";
import { loadFlow } from "@/lib/adminPanelData";
import FlowView from "@/components/admin/dashboard/FlowView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Veri akışı" };

export default async function Page() {
  await requirePageSession();
  return <FlowView data={await loadFlow()} />;
}
