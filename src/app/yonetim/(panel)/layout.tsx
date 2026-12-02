import { requirePageSession } from "@/lib/adminAuth";
import { loadShell, panelUi } from "@/lib/adminPanelData";
import FernlyShell from "@/components/ui/fernly-project-dashboard";
import { LogoutButton } from "@/components/admin/LogoutButton";

/**
 * Signed-in owner pages: the panel shell (sidebar / phone tab bar, notifications, theme). The session is checked here
 * for the frame AND again by every page itself (a layout is not re-run on client navigation, so it must never be the
 * only check).
 */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { session, csrf } = await requirePageSession();
  const [shell, ui] = await Promise.all([loadShell(), panelUi()]);
  return (
    <FernlyShell email={session.email} theme={ui.theme} accent={ui.accent} {...shell} logout={<LogoutButton csrf={csrf} />}>
      {children}
    </FernlyShell>
  );
}
