import { SiteChrome } from "@/components/SiteChrome";

/** Storefront pages: the shared root layout gives <html>, fonts and metadata; this group adds the store's chrome. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
