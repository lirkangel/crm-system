import { useLocation } from "react-router";

/** Router state for a link to a detail page, so the page's back link returns to where the user came from. */
export function fromState(pathname: string, search = ""): { from: string } {
  return { from: `${pathname}${search}` };
}

/** Where a detail page's back link goes: the page the user came from (an in-app path only), else the fallback. */
export function useBackTarget(fallback: string): string {
  const state = useLocation().state as { from?: unknown } | null;
  const from = state?.from;
  return typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : fallback;
}
