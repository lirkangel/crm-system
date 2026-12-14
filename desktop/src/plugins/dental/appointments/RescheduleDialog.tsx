import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorNotice } from "@/plugins/hotel/ErrorNotice";
import { clinicDate, clinicTimeOfDay, toClinicDateTime } from "../clinicTime";
import { useRescheduleAppointment } from "../hooks";
import type { AppointmentView, RescheduleRequest } from "../types";
import { useReloadOnStale } from "./staleState";

const MIN_DURATION = 5;
const MAX_DURATION = 480;
const MAX_DENTIST = 200;

interface Props {
  appointment: AppointmentView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Moves a BOOKED appointment; starts from its current clinic-time date, time, duration and dentist. */
export function RescheduleDialog({ appointment, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <RescheduleBody appointment={appointment} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function RescheduleBody({ appointment, onOpenChange }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const reschedule = useRescheduleAppointment();
  const reloadOnStale = useReloadOnStale();
  const [date, setDate] = useState(() => clinicDate(appointment.startsAt));
  const [time, setTime] = useState(() => clinicTimeOfDay(appointment.startsAt));
  const [duration, setDuration] = useState(String(appointment.durationMinutes));
  const [dentist, setDentist] = useState(appointment.dentist ?? "");
  const [errors, setErrors] = useState<{ date?: string; time?: string; duration?: string; dentist?: string }>({});
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    const errs: typeof errors = {};
    if (!date) errs.date = t("dental.newAppointment.required");
    if (!time) errs.time = t("dental.newAppointment.required");
    const minutes = Number(duration);
    if (!Number.isInteger(minutes) || minutes < MIN_DURATION || minutes > MAX_DURATION) {
      errs.duration = t("dental.newAppointment.invalidDuration", { min: MIN_DURATION, max: MAX_DURATION });
    }
    const trimmedDentist = dentist.trim();
    if (trimmedDentist.length > MAX_DENTIST) {
      errs.dentist = t("dental.appointment.reschedule.dentistTooLong", { max: MAX_DENTIST });
    }
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length > 0) return;

    // The server leaves the dentist alone only for null; a blank string clears it. The field is prefilled with the
    // current value, so sending it as it stands is a no-op and an emptied field really clears the dentist.
    const body: RescheduleRequest = {
      startsAt: toClinicDateTime(date, time),
      durationMinutes: minutes,
      dentist: trimmedDentist,
    };
    try {
      await reschedule.mutateAsync({ appointmentId: appointment.id, body, version: appointment.version });
      toast.success(t("dental.appointment.reschedule.done"));
      onOpenChange(false);
    } catch (err) {
      setError(err);
      reloadOnStale(appointment.id, err);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("dental.appointment.reschedule.title")}</DialogTitle>
        <DialogDescription>{t("dental.newAppointment.clinicTimeHint")}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid gap-1">
          <Label htmlFor="rs-date">{t("dental.newAppointment.date")}</Label>
          <Input id="rs-date" type="date" value={date} aria-invalid={!!errors.date} onChange={(e) => setDate(e.target.value)} className="w-44" />
          {errors.date && <p className="text-destructive text-xs">{errors.date}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rs-time">{t("dental.newAppointment.time")}</Label>
          <Input id="rs-time" type="time" value={time} aria-invalid={!!errors.time} onChange={(e) => setTime(e.target.value)} className="w-32" />
          {errors.time && <p className="text-destructive text-xs">{errors.time}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rs-duration">{t("dental.newAppointment.duration")}</Label>
          <Input
            id="rs-duration"
            type="number"
            min={MIN_DURATION}
            max={MAX_DURATION}
            value={duration}
            aria-invalid={!!errors.duration}
            onChange={(e) => setDuration(e.target.value)}
            className="w-28"
          />
          {errors.duration && <p className="text-destructive text-xs">{errors.duration}</p>}
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="rs-dentist">{t("dental.appointments.dentist")}</Label>
        <Input
          id="rs-dentist"
          value={dentist}
          aria-invalid={!!errors.dentist}
          onChange={(e) => setDentist(e.target.value)}
        />
        {errors.dentist && <p className="text-destructive text-xs">{errors.dentist}</p>}
      </div>
      {error != null && (
        <ErrorNotice error={error} onReload={isVersionConflict(error) ? () => onOpenChange(false) : undefined} />
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        <Button type="button" disabled={reschedule.isPending} onClick={() => void save()}>
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
