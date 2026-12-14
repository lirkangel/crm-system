import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBackTarget } from "@/lib/navigation/backLink";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { displayDate } from "@/plugins/hotel/today";
import { clinicDate, clinicTimeOfDay, hasStarted, useNow } from "../clinicTime";
import { useAppointment, useMarkArrived, useMarkNoShow } from "../hooks";
import { AppointmentStatusBadge } from "./AppointmentStatusBadge";
import { CancelAppointmentDialog } from "./CancelAppointmentDialog";
import { RescheduleDialog } from "./RescheduleDialog";
import { PrevisitSection } from "../previsit/PrevisitSection";
import { useReloadOnStale } from "./staleState";
import { VisitLinkSection } from "./VisitLinkSection";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** Appointment detail: header, the action bar and the patient's pre-visit link. */
export function AppointmentPage() {
  const { t } = useTranslation();
  const backTarget = useBackTarget("/dental");
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useCurrentUser();
  const appointment = useAppointment(id);
  const arrived = useMarkArrived();
  const noShow = useMarkNoShow();
  const reloadOnStale = useReloadOnStale();
  const now = useNow();
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  if (failedWithoutData(appointment) && appointment.error instanceof ApiError && appointment.error.status === 404) {
    return (
      <div className="grid gap-4 p-6">
        <p role="alert">{t("dental.appointment.notFound")}</p>
        <Link to="/dental" className="text-sm underline">
          {t("nav.dental.appointments")}
        </Link>
      </div>
    );
  }
  if (failedWithoutData(appointment)) {
    return (
      <div className="grid gap-4 p-6">
        <ErrorNotice error={appointment.error} onReload={() => void appointment.refetch()} />
      </div>
    );
  }
  const a = appointment.data;
  if (!a || !id) {
    return (
      <div role="status" className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );
  }

  const canWrite = hasPermission(currentUser, "dental.appointments.write");
  const booked = a.status === "BOOKED";
  const busy = arrived.isPending || noShow.isPending;

  const act = async (run: () => Promise<unknown>, done: string) => {
    setActionError(null);
    try {
      await run();
      toast.success(done);
    } catch (err) {
      setActionError(err);
      reloadOnStale(a.id, err);
    }
  };

  return (
    <div className="grid gap-6 p-6">
      <Link to={backTarget} className="text-muted-foreground text-sm hover:underline">
        {t("dental.appointment.back")}
      </Link>
      <StaleDataNotice query={appointment} />

      <header className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{a.patientName}</h1>
          <AppointmentStatusBadge status={a.status} />
          {a.previsit === "SUBMITTED" && (
            <Badge variant="secondary">{t("dental.appointments.formSubmitted")}</Badge>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Field label={t("dental.appointments.phone")}>{a.patientPhone}</Field>
          <Field label={t("dental.newAppointment.date")}>{displayDate(clinicDate(a.startsAt))}</Field>
          <Field label={t("dental.appointments.time")}>
            {clinicTimeOfDay(a.startsAt)}
            <span className="text-muted-foreground ml-1 text-xs">
              {t("dental.appointments.minutes", { count: a.durationMinutes })}
            </span>
          </Field>
          <Field label={t("dental.appointments.dentist")}>{a.dentist ?? ""}</Field>
          <Field label={t("dental.appointments.reason")}>{a.reason ?? ""}</Field>
          <Field label={t("dental.appointment.createdAt")}>
            {`${displayDate(clinicDate(a.createdAt))} ${clinicTimeOfDay(a.createdAt)}`}
          </Field>
        </dl>
        <p className="text-muted-foreground text-xs">{t("dental.newAppointment.clinicTimeHint")}</p>
      </header>

      {actionError != null && <ErrorNotice error={actionError} onReload={() => void appointment.refetch()} />}
      {canWrite && booked && (
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={a.patientName}>
          <Button type="button" disabled={busy} onClick={() => void act(() => arrived.mutateAsync({ appointmentId: a.id }), t("dental.appointments.arrivedDone"))}>
            {t("dental.appointments.arrived")}
          </Button>
          {hasStarted(a.startsAt, now) && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void act(() => noShow.mutateAsync({ appointmentId: a.id }), t("dental.appointments.noShowDone"))}
            >
              {t("dental.appointments.noShow")}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => setRescheduleOpen(true)}>
            {t("dental.appointment.reschedule.open")}
          </Button>
          <Button type="button" variant="destructive" onClick={() => setCancelOpen(true)}>
            {t("dental.appointment.cancel")}
          </Button>
        </div>
      )}

      {booked && <VisitLinkSection appointmentId={a.id} canWrite={canWrite} />}
      <PrevisitSection appointment={a} />

      <RescheduleDialog appointment={a} open={rescheduleOpen} onOpenChange={setRescheduleOpen} />
      <CancelAppointmentDialog appointment={a} open={cancelOpen} onOpenChange={setCancelOpen} />
    </div>
  );
}
