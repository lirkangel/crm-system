import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

/** The "Loading…" line a page or section shows until its first data arrives. */
export function LoadingNotice({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" className={cn("text-muted-foreground text-sm", className)}>
      {t("common.loading")}
    </div>
  );
}
