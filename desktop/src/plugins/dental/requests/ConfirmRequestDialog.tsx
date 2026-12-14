import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { isVersionConflict } from "@/api/errors";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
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
import { fromState } from "@/lib/navigation/backLink";
import { ErrorNotice } from "@/plugins/hotel/ErrorNotice";
import { displayDate } from "@/plugins/hotel/today";
import { clinicDate, clinicTimeOfDay, toClinicDateTime } from "../clinicTime";
import { useConfirmBookingRequest } from "../hooks";
import type { BookingRequestMatch, BookingRequestView, ConfirmRequest } from "../types";
import { useReloadRequestOnStale } from "./staleState";

const MIN_DURATION = 5;
const MAX_DURATION = 480;
const MAX_DENTIST = 200;
const NEW_PATIENT = "__new__";

interface Props {
  request: BookingRequestView;
  /** Existing patients with the same phone; empty when the user may not read patients. */
  matches: BookingRequestMatch[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Confirms a pending request into an appointment: pick the patient, optionally move the time. Its own body holds the
 * mutation, so a refusal from one attempt never shows on the next.
 */
export function ConfirmRequestDialog({ request, matches, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ConfirmBody request={request} matches={matches} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function ConfirmBody({ request, matches, onOpenChange }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentUser } = useCurrentUser();
  const canCheckMatches = hasPermission(currentUser, "dental.patients.read");
  const confirm = useConfirmBookingRequest();
  const reloadOnStale = useReloadRequestOnStale();
  // The version the staff saw when opening: a retry after a conflict stays stale until they reload.
  const [version] = useState(request.version);
  const requestedDate = clinicDate(request.startsAt);
  const requestedTime = clinicTimeOfDay(request.startsAt);
  // With same-phone matches nothing is preselected: the desk picks a match or "new patient" on purpose.
  const [patientId, setPatientId] = useState<string | null>(matches.length > 0 ? null : NEW_PATIENT);
  const [date, setDate] = useState(requestedDate);
  const [time, setTime] = useState(requestedTime);
  const [duration, setDuration] = useState(String(request.durationMinutes));
  const [dentist, setDentist] = useState("");
  const [errors, setErrors] = useState<{ date?: string; time?: string; duration?: string; dentist?: string }>({});
  const [error, setError] = useState<unknown>(null);
  // The body of the attempt that found no free chair, resent with `override` only on the explicit click.
  const [fullBody, setFullBody] = useState<ConfirmRequest | null>(null);
  // The request was decided by someone else: the message stays, nothing more can be sent from here.
  const [closed, setClosed] = useState(false);

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setError(null);
    setFullBody(null);
  };

  const send = async (body: ConfirmRequest) => {
    setError(null);
    setFullBody(null);
    try {
      const appointment = await confirm.mutateAsync({ requestId: request.id, version, body });
      toast.success(t("dental.requests.confirm.done"));
      onOpenChange(false);
      navigate(`/dental/appointments/${appointment.id}`, { state: fromState("/dental/requests") });
    } catch (err) {
      setError(err);
      if (err instanceof ApiError && err.code === "DENTAL_SLOT_FULL") setFullBody(body);
      if (err instanceof ApiError && err.code === "DENTAL_REQUEST_CLOSED") setClosed(true);
      reloadOnStale(request.id, err);
    }
  };

  const submit = () => {
    if (patientId === null) return;
    const errs: typeof errors = {};
    if (!date) errs.date = t("dental.newAppointment.required");
    if (!time) errs.time = t("dental.newAppointment.required");
    const minutes = Number(duration);
    if (!Number.isInteger(minutes) || minutes < MIN_DURATION || minutes > MAX_DURATION) {
      errs.duration = t("dental.newAppointment.invalidDuration", { min: MIN_DURATION, max: MAX_DURATION });
    }
    const trimmedDentist = dentist.trim();
    if (trimmedDentist.length > MAX_DENTIST) {
      errs.dentist = t("dental.requests.confirm.dentistTooLong", { max: MAX_DENTIST });
    }
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length > 0) return;

    // Unchanged fields are left out so the server keeps the requested slot.
    const body: ConfirmRequest = {};
    if (patientId !== NEW_PATIENT) body.patientId = patientId;
    if (date !== requestedDate || time !== requestedTime) body.startsAt = toClinicDateTime(date, time);
    if (minutes !== request.durationMinutes) body.durationMinutes = minutes;
    if (trimmedDentist) body.dentist = trimmedDentist;
    void send(body);
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("dental.requests.confirm.title")}</DialogTitle>
        <DialogDescription>
          {request.fullName}, {displayDate(requestedDate)} {requestedTime}. {t("dental.newAppointment.clinicTimeHint")}
        </DialogDescription>
      </DialogHeader>
      <fieldset disabled={confirm.isPending || closed} className="m-0 grid min-w-0 gap-4 border-0 p-0">
      <div className="grid gap-2" role="group" aria-labelledby="cf-patient">
        <span id="cf-patient" className="mb-1 text-sm font-medium">{t("dental.requests.confirm.patient")}</span>
        {matches.map((m) => (
          <label key={m.patientId} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="confirm-patient"
              checked={patientId === m.patientId}
              onChange={() => edit(setPatientId)(m.patientId)}
            />
            {t("dental.requests.confirm.matchLabel", { name: m.fullName, dob: displayDate(m.dateOfBirth) })}
          </label>
        ))}
        {!canCheckMatches && (
          <p className="text-muted-foreground text-xs">{t("dental.requests.confirm.cannotCheckMatches")}</p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="confirm-patient"
            checked={patientId === NEW_PATIENT}
            onChange={() => edit(setPatientId)(NEW_PATIENT)}
          />
          {t("dental.requests.confirm.newPatient")}
        </label>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid gap-1">
          <Label htmlFor="cf-date">{t("dental.requests.confirm.date")}</Label>
          <Input id="cf-date" type="date" value={date} aria-invalid={!!errors.date} onChange={(e) => edit(setDate)(e.target.value)} className="w-44" />
          {errors.date && <p className="text-destructive text-xs">{errors.date}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="cf-time">{t("dental.requests.confirm.time")}</Label>
          <Input id="cf-time" type="time" value={time} aria-invalid={!!errors.time} onChange={(e) => edit(setTime)(e.target.value)} className="w-32" />
          {errors.time && <p className="text-destructive text-xs">{errors.time}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="cf-duration">{t("dental.requests.confirm.duration")}</Label>
          <Input
            id="cf-duration"
            type="number"
            min={MIN_DURATION}
            max={MAX_DURATION}
            value={duration}
            aria-invalid={!!errors.duration}
            onChange={(e) => edit(setDuration)(e.target.value)}
            className="w-28"
          />
          {errors.duration && <p className="text-destructive text-xs">{errors.duration}</p>}
        </div>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="cf-dentist">{t("dental.requests.confirm.dentist")}</Label>
        <Input id="cf-dentist" value={dentist} aria-invalid={!!errors.dentist} onChange={(e) => edit(setDentist)(e.target.value)} />
        {errors.dentist && <p className="text-destructive text-xs">{errors.dentist}</p>}
      </div>
      </fieldset>
      {error != null && (
        <ErrorNotice error={error} onReload={isVersionConflict(error) ? () => onOpenChange(false) : undefined} />
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        {fullBody && !closed && (
          <Button
            type="button"
            variant="destructive"
            disabled={confirm.isPending}
            onClick={() => void send({ ...fullBody, override: true })}
          >
            {t("dental.requests.confirm.bookAnyway")}
          </Button>
        )}
        {!closed && (
          <Button type="button" disabled={confirm.isPending || patientId === null} onClick={submit}>
            {t("dental.requests.confirm.submit")}
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  );
}
