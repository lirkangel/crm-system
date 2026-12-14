import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { isVersionConflict } from "@/api/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ErrorNotice } from "@/plugins/hotel/ErrorNotice";
import { useDeclineBookingRequest } from "../hooks";
import type { BookingRequestView } from "../types";
import { useReloadRequestOnStale } from "./staleState";

const MAX_REASON = 200;

interface Props {
  request: BookingRequestView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Declines a pending request with an optional reason. */
export function DeclineRequestDialog({ request, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <DeclineBody request={request} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function DeclineBody({ request, onOpenChange }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const decline = useDeclineBookingRequest();
  const reloadOnStale = useReloadRequestOnStale();
  // The version the staff saw when opening: a retry after a conflict stays stale until they reload.
  const [version] = useState(request.version);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [closed, setClosed] = useState(false);

  const submit = async () => {
    const trimmed = reason.trim();
    setError(null);
    if (trimmed.length > MAX_REASON) {
      setReasonError(t("dental.requests.decline.reasonTooLong", { max: MAX_REASON }));
      return;
    }
    setReasonError(null);
    try {
      await decline.mutateAsync({
        requestId: request.id,
        version,
        body: trimmed ? { reason: trimmed } : {},
      });
      toast.success(t("dental.requests.decline.done"));
      onOpenChange(false);
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.code === "DENTAL_REQUEST_CLOSED") setClosed(true);
      reloadOnStale(request.id, err);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("dental.requests.decline.title")}</DialogTitle>
        <DialogDescription>{t("dental.requests.decline.body")}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1">
        <Label htmlFor="decline-reason">{t("dental.requests.decline.reason")}</Label>
        <Textarea
          id="decline-reason"
          value={reason}
          aria-invalid={!!reasonError}
          disabled={decline.isPending}
          onChange={(e) => setReason(e.target.value)}
        />
        {reasonError && <p className="text-destructive text-xs">{reasonError}</p>}
      </div>
      {error != null && (
        <ErrorNotice error={error} onReload={isVersionConflict(error) ? () => onOpenChange(false) : undefined} />
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t("dental.requests.decline.keep")}
        </Button>
        {!closed && (
          <Button type="button" variant="destructive" disabled={decline.isPending} onClick={() => void submit()}>
            {t("dental.requests.decline.submit")}
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  );
}
