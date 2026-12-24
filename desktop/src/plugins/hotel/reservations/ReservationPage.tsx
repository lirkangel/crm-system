import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";

import { ApiError } from "@/api/client";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { formatDateTimeVn } from "@/lib/format/date";
import { formatVnd } from "@/lib/format/currency";
import { useBackTarget } from "@/lib/navigation/backLink";
import { StatusBadge } from "../components/StatusBadge";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { useFolio, usePreArrivalGuests, useReservation } from "../hooks";
import { displayDate, hotelBusinessDate, useHotelBusinessToday } from "../today";
import { CancelDialog } from "./CancelDialog";
import { FolioSection } from "../folio/FolioSection";
import { CheckInDialog } from "./CheckInDialog";
import { CheckOutControls } from "./CheckOutControls";
import { OnlineCheckinSection } from "./OnlineCheckinSection";
import { StayGuestsSection } from "./StayGuestsSection";
import { UndoCheckInDialog } from "./UndoCheckInDialog";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** Reservation detail: header, guests, online check-in and the action bar. */
export function ReservationPage() {
  const { t } = useTranslation();
  const backTarget = useBackTarget("/hotel/reservations");
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useCurrentUser();
  const reservation = useReservation(id);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  // The online submission picked with "Use for check-in": the dialog starts with it in the first empty block.
  const [initialSubmission, setInitialSubmission] = useState<string | undefined>();
  const canReadSubmissions = hasPermission(currentUser, "hotel.stays.read");
  // Online submissions only matter (and are only offered) before check-in.
  const submissions = usePreArrivalGuests(id, canReadSubmissions && reservation.data?.status === "CONFIRMED");
  // FolioSection mounts only once the reservation is here: ask for its folio now, alongside, not after.
  useFolio(id, hasPermission(currentUser, "hotel.folio.read"));
  const businessToday = useHotelBusinessToday();

  // A failed background refresh keeps the loaded page (and any open dialog) with a banner; only a first load
  // that fails replaces the page.
  if (failedWithoutData(reservation) && reservation.error instanceof ApiError && reservation.error.status === 404) {
    return (
      <div className="grid gap-4 p-6">
        <p role="alert">{t("hotel.detail.notFound")}</p>
        <Link to="/hotel" className="text-sm underline">
          {t("nav.hotel.frontDesk")}
        </Link>
      </div>
    );
  }
  if (failedWithoutData(reservation)) {
    return (
      <div className="grid gap-4 p-6">
        <ErrorNotice error={reservation.error} onReload={() => void reservation.refetch()} />
      </div>
    );
  }
  const r = reservation.data;
  if (!r || !id) {
    return (
      <div role="status" className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );
  }

  const can = (permission: string) => hasPermission(currentUser, permission);
  const showStayGuests = can("hotel.stays.read") && (r.status === "CHECKED_IN" || r.status === "CHECKED_OUT");
  const showOnline = r.status === "CONFIRMED";
  const canCheckIn = r.status === "CONFIRMED" && can("hotel.stays.checkin");
  // The server undoes a check-in only on its business day; past that the button would only earn a refusal.
  const checkedInToday = !!r.checkedInAt && hotelBusinessDate(new Date(r.checkedInAt)) === businessToday;
  const canUndoCheckIn = r.status === "CHECKED_IN" && can("hotel.stays.checkin") && checkedInToday;
  const canCancel = r.status === "CONFIRMED" && can("hotel.reservations.cancel");

  return (
    <div className="grid gap-6 p-6">
      <Link to={backTarget} className="text-muted-foreground text-sm hover:underline">
        {t("hotel.detail.back")}
      </Link>
      <StaleDataNotice query={reservation} />

      <header className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{r.code}</h1>
          <StatusBadge status={r.status} />
        </div>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Field label={t("hotel.detail.guest")}>{r.guestName}</Field>
          <Field label={t("hotel.detail.room")}>{r.roomNumber}</Field>
          <Field label={t("hotel.detail.stay")}>
            {`${displayDate(r.checkIn)} – ${displayDate(r.checkOut)} (${t("hotel.detail.nights", { count: r.nights })})`}
          </Field>
          <Field label={t("hotel.detail.adults")}>{r.adults}</Field>
          <Field label={t("hotel.detail.nightlyRate")}>{formatVnd(r.nightlyRateGrossVnd)}</Field>
          <Field label={t("hotel.detail.total")}>{formatVnd(r.totalGrossVnd)}</Field>
          <Field label={t("hotel.detail.source")}>
            {t(`hotel.newReservation.sources.${r.source}`)}
            {r.otaChannel && ` · ${t(`hotel.newReservation.channels.${r.otaChannel}`)}`}
          </Field>
          {r.otaReference && <Field label={t("hotel.detail.otaReference")}>{r.otaReference}</Field>}
          <Field label={t("hotel.detail.createdAt")}>{formatDateTimeVn(r.createdAt)}</Field>
          {r.checkedInAt && <Field label={t("hotel.detail.checkedInAt")}>{formatDateTimeVn(r.checkedInAt)}</Field>}
          {r.checkedOutAt && <Field label={t("hotel.detail.checkedOutAt")}>{formatDateTimeVn(r.checkedOutAt)}</Field>}
          {r.cancelledAt && <Field label={t("hotel.detail.cancelledAt")}>{formatDateTimeVn(r.cancelledAt)}</Field>}
        </dl>
        {r.notes && (
          <div className="grid gap-0.5">
            <span className="text-muted-foreground text-xs">{t("hotel.detail.notes")}</span>
            <p className="text-sm">{r.notes}</p>
          </div>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={r.code}>
        {canCheckIn && (
          <Button type="button" onClick={() => setCheckInOpen(true)}>
            {t("hotel.checkIn.open")}
          </Button>
        )}
        {canUndoCheckIn && (
          <Button type="button" variant="outline" onClick={() => setUndoOpen(true)}>
            {t("hotel.checkIn.undo")}
          </Button>
        )}
        <CheckOutControls reservation={r} />
        {canCancel && (
          <Button type="button" variant="destructive" onClick={() => setCancelOpen(true)}>
            {t("hotel.detail.cancel")}
          </Button>
        )}
      </div>

      {showStayGuests && <StayGuestsSection reservationId={id} canCorrect={can("hotel.stays.checkin") && r.status === "CHECKED_IN"} />}
      {showOnline && (
        <OnlineCheckinSection
          reservationId={id}
          onUseForCheckin={
            can("hotel.stays.checkin")
              ? (g) => {
                  setInitialSubmission(g.id);
                  setCheckInOpen(true);
                }
              : undefined
          }
        />
      )}
      <FolioSection reservationId={id} />

      <CancelDialog reservation={r} open={cancelOpen} onOpenChange={setCancelOpen} />
      {checkInOpen && canCheckIn && (
        <CheckInDialog
          reservation={r}
          submissions={submissions.data ?? []}
          initialSubmissionId={initialSubmission}
          onDone={() => {
            setCheckInOpen(false);
            setInitialSubmission(undefined);
          }}
        />
      )}
      <UndoCheckInDialog reservation={r} open={undoOpen} onOpenChange={setUndoOpen} />
    </div>
  );
}
