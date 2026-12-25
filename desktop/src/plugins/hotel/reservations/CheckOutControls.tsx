import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { ConfirmDialogContent } from "@/components/ConfirmDialogContent";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatVnd } from "@/lib/format/currency";
import { ErrorNotice } from "../ErrorNotice";
import { hotelKeys } from "../keys";
import { useCheckOutMutation, useFolio, useReloadOnStaleStatus, useUndoCheckOutMutation } from "../hooks";
import type { ReservationView } from "../types";

/**
 * The server only undoes a check-out on the same business date, whose cutoff is server config; a check-out older
 * than a day is surely past it, so only those hide the button. Anything else is decided (and explained) by the server.
 */
const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

function withinUndoWindow(checkedOutAt: string | null): boolean {
  const at = checkedOutAt ? Date.parse(checkedOutAt) : NaN;
  return Number.isFinite(at) && Date.now() - at <= UNDO_WINDOW_MS;
}

/** Check-out (zero balance only) and undo check-out, for the reservation action bar. */
export function CheckOutControls({ reservation }: { reservation: ReservationView }) {
  const { t } = useTranslation();
  const { currentUser } = useCurrentUser();
  const canCheckOut = hasPermission(currentUser, "hotel.stays.checkout");
  const canReadFolio = hasPermission(currentUser, "hotel.folio.read");
  const checkedIn = reservation.status === "CHECKED_IN";
  const folio = useFolio(reservation.id, checkedIn && canCheckOut && canReadFolio);
  // Which dialog, not just "open": a check-out turns the reservation to CHECKED_OUT before its dialog closes, and that
  // must not open the undo dialog.
  const [action, setAction] = useState<"checkout" | "undo" | null>(null);

  if (!canCheckOut) return null;

  if (reservation.status === "CHECKED_OUT") {
    if (!withinUndoWindow(reservation.checkedOutAt)) return null;
    return (
      <>
        <Button type="button" variant="outline" onClick={() => setAction("undo")}>
          {t("hotel.checkout.undo")}
        </Button>
        {action === "undo" && <UndoCheckOutDialog reservation={reservation} onClose={() => setAction(null)} />}
      </>
    );
  }

  if (!checkedIn) return null;

  // Without hotel.folio.read the balance is unknown here, so the server's check decides.
  if (canReadFolio) {
    if (!folio.data) return null; // loading, or failed (the folio section shows the error)
    if (folio.data.balanceGrossVnd !== 0) {
      return (
        <p className="text-destructive text-sm">
          {t("hotel.checkout.balanceDue", { balance: formatVnd(folio.data.balanceGrossVnd) })}
          {". "}
          {t("hotel.checkout.balanceNotZero")}
        </p>
      );
    }
  }
  return (
    <>
      <Button type="button" onClick={() => setAction("checkout")}>
        {t("hotel.checkout.open")}
      </Button>
      {action === "checkout" && <CheckOutDialog reservation={reservation} onClose={() => setAction(null)} />}
    </>
  );
}

interface DialogProps {
  reservation: ReservationView;
  onClose: () => void;
}

/** Confirms, then checks the reservation out. Mount it only while open. */
function CheckOutDialog({ reservation, onClose }: DialogProps) {
  const { t } = useTranslation();
  const checkOut = useCheckOutMutation();
  const qc = useQueryClient();
  const reloadOnStaleStatus = useReloadOnStaleStatus();
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    try {
      await checkOut.mutateAsync({ reservationId: reservation.id });
      toast.success(t("hotel.checkout.done"));
      onClose();
    } catch (err) {
      setError(err);
      // A refused check-out means the balance we showed was stale.
      if (err instanceof ApiError && err.code === "HOTEL_BALANCE_DUE") {
        void qc.invalidateQueries({ queryKey: hotelKeys.folio(reservation.id) });
      }
      reloadOnStaleStatus(reservation.id, err);
    } finally {
      busy.current = false;
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ConfirmDialogContent
        title={t("hotel.checkout.title")}
        body={t("hotel.checkout.body", { code: reservation.code })}
        keepLabel={t("hotel.checkout.keep")}
        onKeep={onClose}
        action={
          <Button type="button" disabled={checkOut.isPending} onClick={() => void confirm()}>
            {t("hotel.checkout.confirm")}
          </Button>
        }
      >
        {error != null && <ErrorNotice error={error} />}
      </ConfirmDialogContent>
    </Dialog>
  );
}

/** Confirms, then takes back a check-out. Mount it only while open. */
function UndoCheckOutDialog({ reservation, onClose }: DialogProps) {
  const { t } = useTranslation();
  const undo = useUndoCheckOutMutation();
  const reloadOnStaleStatus = useReloadOnStaleStatus();
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    try {
      await undo.mutateAsync({ reservationId: reservation.id });
      toast.success(t("hotel.checkout.undone"));
      onClose();
    } catch (err) {
      setError(err);
      reloadOnStaleStatus(reservation.id, err);
    } finally {
      busy.current = false;
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ConfirmDialogContent
        title={t("hotel.checkout.undoTitle")}
        body={t("hotel.checkout.undoBody", { code: reservation.code })}
        keepLabel={t("hotel.checkout.undoKeep")}
        onKeep={onClose}
        action={
          <Button type="button" variant="destructive" disabled={undo.isPending} onClick={() => void confirm()}>
            {t("hotel.checkout.undo")}
          </Button>
        }
      >
        {error != null && <UndoError error={error} />}
      </ConfirmDialogContent>
    </Dialog>
  );
}

/** The server's refusal of a late undo carries an English message, so that one gets its own text. */
function UndoError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!(error instanceof ApiError && error.code === "HOTEL_INVALID_STATE")) return <ErrorNotice error={error} />;
  return (
    <p role="alert" className="text-destructive rounded-md border p-3 text-sm">
      {t("hotel.checkout.undoWindow")}
    </p>
  );
}
