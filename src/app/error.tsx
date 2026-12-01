"use client";
import { ErrorContent } from "@/components/ErrorContent";

/** Last-resort boundary under the root layout (no store chrome around it). */
export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorContent {...props} />;
}
