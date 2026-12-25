import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ConfirmDialogContent } from "@/components/ConfirmDialogContent";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorNotice } from "../ErrorNotice";
import { useUndoCheckInMutation, useReloadOnStaleStatus } from "../hooks";
import type { ReservationView } from "../types";

interface Props {
  reservation: ReservationView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Confirms, then takes back a check-in. The server allows it only on the business day of the check-in while the
 * folio has no extra charges (its cutoff is server config), so a refusal is shown as it comes.
 */
export function UndoCheckInDialog({ reservation, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <UndoBody reservation={reservation} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function UndoBody({ reservation, onOpenChange }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const undo = useUndoCheckInMutation();
  const [error, setError] = useState<unknown>(null);
  const reloadOnStaleStatus = useReloadOnStaleStatus();

  const confirm = async () => {
    setError(null);
    try {
      await undo.mutateAsync({ reservationId: reservation.id });
      toast.success(t("hotel.checkIn.undone"));
      onOpenChange(false);
    } catch (err) {
      setError(err);
      reloadOnStaleStatus(reservation.id, err);
    }
  };

  return (
    <ConfirmDialogContent
      title={t("hotel.checkIn.undoTitle")}
      body={t("hotel.checkIn.undoBody", { code: reservation.code })}
      keepLabel={t("hotel.checkIn.undoKeep")}
      onKeep={() => onOpenChange(false)}
      action={
        <Button type="button" variant="destructive" disabled={undo.isPending} onClick={() => void confirm()}>
          {t("hotel.checkIn.undo")}
        </Button>
      }
    >
      {error != null && <ErrorNotice error={error} />}
    </ConfirmDialogContent>
  );
}
