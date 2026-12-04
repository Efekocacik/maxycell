import type { Metadata } from "next";
import { requirePageSession } from "@/lib/adminAuth";
import { panelCatalog } from "@/lib/adminPanelData";
import { storeCapability } from "@/lib/wooAdmin";
import { env } from "@/lib/env";
import { LogoutButton } from "@/components/admin/LogoutButton";
import SettingsView from "@/components/admin/dashboard/SettingsView";
import { ImportOrders } from "@/components/admin/dashboard/ImportOrders";
import { SentosCard } from "@/components/admin/dashboard/SentosCard";
import { sentosPanel } from "@/lib/sentos";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ayarlar" };

export default async function Page() {
  const { session, csrf } = await requirePageSession();
  const { live: storeLive } = await panelCatalog();
  const cap = storeCapability();
  const sentos = await sentosPanel();
  return (
    <SettingsView
      facts={{
        email: session.email,
        storeLive,
        storeHost: env.wooUrl ? new URL(env.wooUrl).host : undefined,
        keyConfigured: cap.configured,
        keyRead: cap.read,
        write: cap.write,
        sentos: !sentos.configured ? "off" : sentos.connection === "ok" ? "on" : "warn",
      }}
      logout={<LogoutButton csrf={csrf} label="Oturumu kapat" />}
      importer={<ImportOrders csrf={csrf} enabled={cap.configured && cap.read !== "denied"} />}
      sentos={<SentosCard csrf={csrf} s={sentos} />}
    />
  );
}
