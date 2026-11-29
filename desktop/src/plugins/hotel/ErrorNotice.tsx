import { useTranslation } from "react-i18next";

import { describeError } from "@/api/errors";
import { Button } from "@/components/ui/button";
import type { QueryLike } from "./queryState";

interface ErrorNoticeProps {
  error: unknown;
  /** Offers a reload: the way out of a stale-version conflict and a retry for a failed read. */
  onReload?: () => void;
}

/** A failed read or write, mapped through describeError; conflicts offer a reload. */
export function ErrorNotice({ error, onReload }: ErrorNoticeProps) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="text-destructive flex items-center gap-3 rounded-md border p-3 text-sm">
      <span>{describeError(error, t)}</span>
      {onReload && (
        <Button type="button" size="sm" variant="outline" onClick={onReload}>
          {t("common.reload")}
        </Button>
      )}
    </div>
  );
}

/**
 * A background refresh (window focus, an invalidation) failed while earlier data is on screen. A small banner above
 * the stale view, with a reload, so the page and any open dialog stay as they are.
 */
export function StaleDataNotice({ query }: { query: QueryLike }) {
  const { t } = useTranslation();
  if (query.error == null || query.data === undefined) return null;
  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      <span>{t("common.staleData", { reason: describeError(query.error, t) })}</span>
      <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>
        {t("common.reload")}
      </Button>
    </div>
  );
}
