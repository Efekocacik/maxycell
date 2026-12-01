"use client";
import { ErrorContent } from "@/components/ErrorContent";

/** Storefront page errors: shown inside the (site) layout, with the header and footer, as before. */
export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorContent {...props} />;
}
