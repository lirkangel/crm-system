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
import { useCancelReservationMutation, useReloadOnStaleStatus } from "../hooks";
import type { ReservationView } from "../types";

interface Props {
  reservation: ReservationView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirms, then cancels a CONFIRMED reservation. */
export function CancelDialog({ reservation, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <CancelBody reservation={reservation} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function CancelBody({ reservation, onOpenChange }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const cancel = useCancelReservationMutation();
  const [error, setError] = useState<unknown>(null);
  const reloadOnStaleStatus = useReloadOnStaleStatus();

  const confirm = async () => {
    setError(null);
    try {
      await cancel.mutateAsync({ reservationId: reservation.id });
      toast.success(t("hotel.detail.cancelled"));
      onOpenChange(false);
    } catch (err) {
      setError(err);
      reloadOnStaleStatus(reservation.id, err);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("hotel.detail.cancelTitle")}</DialogTitle>
        <DialogDescription>{t("hotel.detail.cancelBody", { code: reservation.code })}</DialogDescription>
      </DialogHeader>
      {error != null && <ErrorNotice error={error} />}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t("hotel.detail.cancelKeep")}
        </Button>
        <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={() => void confirm()}>
          {t("hotel.detail.cancelConfirm")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
