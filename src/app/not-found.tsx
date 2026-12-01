import { NotFoundContent } from "@/components/NotFoundContent";
import { SiteChrome } from "@/components/SiteChrome";

/**
 * An address that matches no route renders here, inside the root layout only (no group layout), so it brings the
 * storefront chrome itself. A switched-off owner area (/yonetim without ADMIN_USERS) lands here too: it looks like any
 * other unknown page.
 */
export default function NotFound() {
  return (
    <SiteChrome>
      <NotFoundContent />
    </SiteChrome>
  );
}
