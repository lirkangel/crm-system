import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("hotel.checkIn.undoTitle")}</DialogTitle>
        <DialogDescription>{t("hotel.checkIn.undoBody", { code: reservation.code })}</DialogDescription>
      </DialogHeader>
      {error != null && <ErrorNotice error={error} />}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t("hotel.checkIn.undoKeep")}
        </Button>
        <Button type="button" variant="destructive" disabled={undo.isPending} onClick={() => void confirm()}>
          {t("hotel.checkIn.undo")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
