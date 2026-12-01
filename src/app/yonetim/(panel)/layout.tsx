import { requirePageSession } from "@/lib/adminAuth";
import { AdminShell } from "@/components/admin/AdminChrome";

/**
 * Signed-in owner pages: the panel shell (sidebar / phone tab bar). The session is checked here for the frame AND again
 * by every page itself (a layout is not re-run on client navigation, so it must never be the only check).
 */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { session, csrf } = await requirePageSession();
  return (
    <AdminShell email={session.email} csrf={csrf}>
      {children}
    </AdminShell>
  );
}
