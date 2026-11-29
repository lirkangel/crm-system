import { useTranslation } from "react-i18next";

import { describeError } from "@/api/errors";
import { Button } from "@/components/ui/button";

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
