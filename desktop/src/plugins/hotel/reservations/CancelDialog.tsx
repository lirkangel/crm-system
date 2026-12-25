import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ConfirmDialogContent } from "@/components/ConfirmDialogContent";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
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
    <ConfirmDialogContent
      title={t("hotel.detail.cancelTitle")}
      body={t("hotel.detail.cancelBody", { code: reservation.code })}
      keepLabel={t("hotel.detail.cancelKeep")}
      onKeep={() => onOpenChange(false)}
      action={
        <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={() => void confirm()}>
          {t("hotel.detail.cancelConfirm")}
        </Button>
      }
    >
      {error != null && <ErrorNotice error={error} />}
    </ConfirmDialogContent>
  );
}
