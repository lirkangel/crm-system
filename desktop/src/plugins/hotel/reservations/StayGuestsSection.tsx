import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { describeError, isVersionConflict } from "@/api/errors";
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
import { Select } from "@/components/ui/select";
import { stayGuestScanPath } from "../api";
import { ErrorNotice } from "../ErrorNotice";
import { useCorrectStayGuestMutation, useStayGuests } from "../hooks";
import { displayDate } from "../today";
import type { IdDocType, StayGuestRequest, StayGuestView } from "../types";
import { IdPhoto } from "./IdPhoto";

const ID_TYPES: IdDocType[] = ["CCCD", "PASSPORT", "OTHER"];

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
      {guests.error ? (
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

const FIELDS = [
  "idType",
  "idNumber",
  "fullName",
  "dateOfBirth",
  "nationality",
  "address",
  "visaNumber",
  "entryDate",
];

interface FormProps {
  reservationId: string;
  guest: StayGuestView;
  onClose: () => void;
  onReload: () => void;
}

function CorrectionForm({ reservationId, guest, onClose, onReload }: FormProps) {
  const { t } = useTranslation();
  const correct = useCorrectStayGuestMutation();
  const [form, setForm] = useState({
    idType: guest.idType,
    idNumber: guest.idNumber,
    fullName: guest.fullName,
    dateOfBirth: guest.dateOfBirth,
    nationality: guest.nationality,
    address: guest.address ?? "",
    visaNumber: guest.visaNumber ?? "",
    entryDate: guest.entryDate ?? "",
  });
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const serverField =
    error instanceof ApiError && error.field
      ? FIELDS.find((f) => f === error.field?.split(".").pop())
      : undefined;
  const fieldError = (name: string): string | undefined =>
    localErrors[name] ?? (serverField === name ? describeError(error, t) : undefined);
  const set = (name: keyof typeof form, value: string) => setForm((f) => ({ ...f, [name]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const nationality = form.nationality.trim().toUpperCase();
    if (!form.idNumber.trim()) errs.idNumber = t("hotel.detail.required");
    if (!form.fullName.trim()) errs.fullName = t("hotel.detail.required");
    if (!form.dateOfBirth) errs.dateOfBirth = t("hotel.detail.required");
    if (!/^[A-Z]{2}$/.test(nationality)) errs.nationality = t("hotel.detail.invalidNationality");
    else if (nationality === "VN" && !form.address.trim()) errs.address = t("hotel.detail.addressRequired");
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;
    const body: StayGuestRequest = {
      idType: form.idType,
      idNumber: form.idNumber.trim(),
      fullName: form.fullName.trim(),
      dateOfBirth: form.dateOfBirth,
      nationality,
      address: form.address.trim() || null,
      visaNumber: form.visaNumber.trim() || null,
      entryDate: form.entryDate || null,
    };
    setError(null);
    try {
      await correct.mutateAsync({ reservationId, stayGuestId: guest.id, body, version: guest.version });
      toast.success(t("hotel.detail.stayGuests.corrected"));
      onClose();
    } catch (err) {
      setError(err);
    }
  };

  const text = (name: keyof typeof form, label: string, type = "text") => (
    <div className="grid gap-1">
      <Label htmlFor={`sg-${name}`}>{label}</Label>
      <Input
        id={`sg-${name}`}
        type={type}
        value={form[name]}
        aria-invalid={!!fieldError(name)}
        onChange={(e) => set(name, e.target.value)}
      />
      {fieldError(name) && <p className="text-destructive text-xs">{fieldError(name)}</p>}
    </div>
  );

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
        <div className="grid gap-1">
          <Label htmlFor="sg-idType">{t("hotel.detail.idType")}</Label>
          <Select id="sg-idType" value={form.idType} onChange={(e) => set("idType", e.target.value)}>
            {ID_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`hotel.detail.idTypes.${type}`)}
              </option>
            ))}
          </Select>
        </div>
        {text("idNumber", t("hotel.detail.idNumber"))}
        {text("fullName", t("hotel.detail.fullName"))}
        {text("dateOfBirth", t("hotel.detail.dateOfBirth"), "date")}
        {text("nationality", t("hotel.detail.nationality"))}
        {text("address", t("hotel.detail.address"))}
        {text("visaNumber", t("hotel.detail.visaNumber"))}
        {text("entryDate", t("hotel.detail.entryDate"), "date")}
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
