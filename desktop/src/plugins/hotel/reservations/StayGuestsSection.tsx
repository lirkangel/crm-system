import { useState, type FormEvent } from "react";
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
import { stayGuestScanPath } from "../api";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { useCorrectStayGuestMutation, useStayGuests } from "../hooks";
import { displayDate } from "../today";
import type { StayGuestView } from "../types";
import { IdPhoto } from "./IdPhoto";
import { IdentityFields } from "./IdentityBlock";
import {
  serverIdentityErrors,
  identityFrom,
  toStayGuestRequest,
  validateIdentity,
  type IdentityErrors,
  type IdentityField,
  type IdentityForm,
} from "./identity";

/** Identity records of the stay; staff with hotel.stays.checkin can correct them. */
export function StayGuestsSection({
  reservationId,
  canCorrect,
}: {
  reservationId: string;
  /** hotel.stays.checkin and a CHECKED_IN stay: the server rejects corrections otherwise. */
  canCorrect: boolean;
}) {
  const { t } = useTranslation();
  const guests = useStayGuests(reservationId);
  const [editing, setEditing] = useState<StayGuestView | null>(null);

  return (
    <section className="grid gap-3" aria-labelledby="stay-guests-title">
      <h2 id="stay-guests-title" className="text-lg font-semibold">
        {t("hotel.detail.stayGuests.title")}
      </h2>
      <StaleDataNotice query={guests} />
      {failedWithoutData(guests) ? (
        <ErrorNotice error={guests.error} onReload={() => void guests.refetch()} />
      ) : guests.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (guests.data ?? []).length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("hotel.detail.stayGuests.empty")}</p>
      ) : (
        <ul className="grid gap-3">
          {(guests.data ?? []).map((g) => (
            <li key={g.id} className="grid gap-2 rounded-md border p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="grid gap-0.5">
                  <span className="font-medium">{g.fullName}</span>
                  <span>
                    {t(`hotel.detail.idTypes.${g.idType}`)} <span>{g.idNumber}</span>
                  </span>
                  <span className="text-muted-foreground">
                    {t("hotel.detail.dateOfBirth")}: {displayDate(g.dateOfBirth)} · {g.nationality}
                  </span>
                  {g.address && <span className="text-muted-foreground">{g.address}</span>}
                  {g.visaNumber && (
                    <span className="text-muted-foreground">
                      {t("hotel.detail.visaNumber")}: {g.visaNumber}
                    </span>
                  )}
                  {g.entryDate && (
                    <span className="text-muted-foreground">
                      {t("hotel.detail.entryDate")}: {displayDate(g.entryDate)}
                    </span>
                  )}
                </div>
                {canCorrect && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing(g)}>
                    {t("hotel.detail.stayGuests.correct")}
                  </Button>
                )}
              </div>
              <IdPhoto path={stayGuestScanPath(reservationId, g.id)} name={g.fullName} />
            </li>
          ))}
        </ul>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && (
          <CorrectionForm
            key={editing.id}
            reservationId={reservationId}
            guest={editing}
            onClose={() => setEditing(null)}
            onReload={() => void guests.refetch()}
          />
        )}
      </Dialog>
    </section>
  );
}

interface FormProps {
  reservationId: string;
  guest: StayGuestView;
  onClose: () => void;
  onReload: () => void;
}

function CorrectionForm({ reservationId, guest, onClose, onReload }: FormProps) {
  const { t } = useTranslation();
  const correct = useCorrectStayGuestMutation();
  const [form, setForm] = useState<IdentityForm>(() => identityFrom(guest));
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<IdentityErrors>({});
  const serverErrors = serverIdentityErrors(error);
  const serverField = serverErrors !== null;
  const errors: IdentityErrors = { ...serverErrors?.[0], ...localErrors };
  const set = (name: IdentityField, value: string) => setForm((f) => ({ ...f, [name]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validateIdentity(form, t);
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setError(null);
    try {
      await correct.mutateAsync({
        reservationId,
        stayGuestId: guest.id,
        body: toStayGuestRequest(form),
        version: guest.version,
      });
      toast.success(t("hotel.detail.stayGuests.corrected"));
      onClose();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("hotel.detail.stayGuests.correctTitle")}</DialogTitle>
        <DialogDescription>{guest.fullName}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-3" noValidate>
        {error != null && (!serverField || isVersionConflict(error)) && (
          <ErrorNotice
            error={error}
            onReload={
              isVersionConflict(error)
                ? () => {
                    onReload();
                    onClose();
                  }
                : undefined
            }
          />
        )}
        <IdentityFields idPrefix="sg" form={form} errors={errors} onChange={set} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={correct.isPending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
