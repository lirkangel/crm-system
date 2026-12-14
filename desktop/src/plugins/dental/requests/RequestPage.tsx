import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";

import { ApiError } from "@/api/client";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { fromState, useBackTarget } from "@/lib/navigation/backLink";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { displayDate } from "@/plugins/hotel/today";
import { clinicDate, clinicTimeOfDay } from "../clinicTime";
import { useBookingRequest } from "../hooks";
import { ConfirmRequestDialog } from "./ConfirmRequestDialog";
import { DeclineRequestDialog } from "./DeclineRequestDialog";
import { RequestStatusBadge } from "./RequestStatusBadge";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** One booking request: what the patient asked for, and Confirm or Decline while it is still pending. */
export function RequestPage() {
  const { t } = useTranslation();
  const backTarget = useBackTarget("/dental/requests");
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useCurrentUser();
  const query = useBookingRequest(id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);

  if (failedWithoutData(query) && query.error instanceof ApiError && query.error.status === 404) {
    return (
      <div className="grid gap-4 p-6">
        <p role="alert">{t("dental.requests.notFound")}</p>
        <Link to="/dental/requests" className="text-sm underline">
          {t("dental.requests.title")}
        </Link>
      </div>
    );
  }
  if (failedWithoutData(query)) {
    return (
      <div className="grid gap-4 p-6">
        <ErrorNotice error={query.error} onReload={() => void query.refetch()} />
      </div>
    );
  }
  const detail = query.data;
  if (!detail || !id) {
    return (
      <div role="status" className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );
  }

  const r = detail.request;
  const canDecline = hasPermission(currentUser, "dental.bookings.write");
  const canConfirm = canDecline && hasPermission(currentUser, "dental.appointments.write");
  const pending = r.status === "PENDING";

  return (
    <div className="grid gap-6 p-6">
      <Link to={backTarget} className="text-muted-foreground text-sm hover:underline">
        {t("dental.requests.back")}
      </Link>
      <StaleDataNotice query={query} />

      <header className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{r.fullName}</h1>
          <RequestStatusBadge status={r.status} />
        </div>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Field label={t("dental.requests.phone")}>{r.phone}</Field>
          <Field label={t("dental.requests.dateOfBirth")}>{displayDate(r.dateOfBirth)}</Field>
          <Field label={t("dental.requests.reason")}>
            {t(`dental.appointment.previsit.reasonCodes.${r.reasonCode}`)}
          </Field>
          <Field label={t("dental.requests.reference")}>{r.reference}</Field>
          <Field label={t("dental.requests.requestedAt")}>
            {displayDate(clinicDate(r.startsAt))} {clinicTimeOfDay(r.startsAt)}
            <span className="text-muted-foreground ml-1 text-xs">
              {t("dental.appointments.minutes", { count: r.durationMinutes })}
            </span>
          </Field>
          <Field label={t("dental.requests.createdAt")}>
            {`${displayDate(clinicDate(r.createdAt))} ${clinicTimeOfDay(r.createdAt)}`}
          </Field>
        </dl>
        <p className="text-muted-foreground text-xs">{t("dental.newAppointment.clinicTimeHint")}</p>
      </header>

      {detail.note && (
        <section className="grid gap-1">
          <h2 className="text-sm font-medium">{t("dental.requests.note")}</h2>
          <p className="text-sm whitespace-pre-wrap">{detail.note}</p>
        </section>
      )}

      {detail.matches.length > 0 && (
        <section className="grid gap-1">
          <h2 className="text-sm font-medium">{t("dental.requests.matches")}</h2>
          <ul className="text-sm">
            {detail.matches.map((m) => (
              <li key={m.patientId}>
                {t("dental.requests.confirm.matchLabel", { name: m.fullName, dob: displayDate(m.dateOfBirth) })}
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.status === "CONFIRMED" && detail.appointmentId && hasPermission(currentUser, "dental.appointments.read") && (
        <Link
          to={`/dental/appointments/${detail.appointmentId}`}
          state={fromState(`/dental/requests/${r.id}`)}
          className="text-sm underline"
        >
          {t("dental.requests.appointment")}
        </Link>
      )}
      {r.status === "DECLINED" && detail.declineReason && (
        <p className="text-sm">{t("dental.requests.declineReason", { reason: detail.declineReason })}</p>
      )}

      {pending && canDecline && (
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={r.fullName}>
          {canConfirm && (
            <Button type="button" onClick={() => setConfirmOpen(true)}>
              {t("dental.requests.confirm.open")}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => setDeclineOpen(true)}>
            {t("dental.requests.decline.open")}
          </Button>
        </div>
      )}

      {/* Mounted whatever the status: a refusal that reloads the request keeps its message in the open dialog. */}
      {canConfirm && (
        <ConfirmRequestDialog request={r} matches={detail.matches} open={confirmOpen} onOpenChange={setConfirmOpen} />
      )}
      {canDecline && <DeclineRequestDialog request={r} open={declineOpen} onOpenChange={setDeclineOpen} />}
    </div>
  );
}
