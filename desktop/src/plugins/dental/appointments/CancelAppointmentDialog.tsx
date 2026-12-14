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
import { ErrorNotice } from "@/plugins/hotel/ErrorNotice";
import { clinicDate, clinicTimeOfDay } from "../clinicTime";
import { useCancelAppointment } from "../hooks";
import type { AppointmentView } from "../types";
import { displayDate } from "@/plugins/hotel/today";
import { useReloadOnStale } from "./staleState";

interface Props {
  appointment: AppointmentView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirms, then cancels a BOOKED appointment. */
export function CancelAppointmentDialog({ appointment, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <CancelBody appointment={appointment} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function CancelBody({ appointment, onOpenChange }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const cancel = useCancelAppointment();
  const [error, setError] = useState<unknown>(null);
  const reloadOnStale = useReloadOnStale();

  const confirm = async () => {
    setError(null);
    try {
      await cancel.mutateAsync({ appointmentId: appointment.id });
      toast.success(t("dental.appointment.cancelled"));
      onOpenChange(false);
    } catch (err) {
      setError(err);
      reloadOnStale(appointment.id, err);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("dental.appointment.cancelTitle")}</DialogTitle>
        <DialogDescription>
          {t("dental.appointment.cancelBody", {
            name: appointment.patientName,
            date: displayDate(clinicDate(appointment.startsAt)),
            time: clinicTimeOfDay(appointment.startsAt),
          })}
        </DialogDescription>
      </DialogHeader>
      {error != null && <ErrorNotice error={error} />}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t("dental.appointment.cancelKeep")}
        </Button>
        <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={() => void confirm()}>
          {t("dental.appointment.cancelConfirm")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
