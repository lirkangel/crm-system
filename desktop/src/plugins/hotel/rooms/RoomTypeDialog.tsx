import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { describeError, isVersionConflict } from "@/api/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/MoneyInput";
import { ErrorNotice } from "../ErrorNotice";
import { useCreateRoomTypeMutation, useUpdateRoomTypeMutation } from "../hooks";
import type { RoomTypeRequest, RoomTypeView } from "../types";

const LOCAL_FIELDS = ["code", "maxGuests", "nightlyRateGrossVnd"];

interface Props {
  /** The room type to edit; undefined to create. */
  roomType?: RoomTypeView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called to refetch after a version conflict. */
  onReload: () => void;
}

export function RoomTypeDialog(props: Props) {
  // Remount the body per opening so the form starts from the current record.
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <RoomTypeForm {...props} />}
    </Dialog>
  );
}

function RoomTypeForm({ roomType, onOpenChange, onReload }: Props) {
  const { t } = useTranslation();
  const create = useCreateRoomTypeMutation();
  const update = useUpdateRoomTypeMutation();
  const [code, setCode] = useState(roomType?.code ?? "");
  const [nameVi, setNameVi] = useState(roomType?.nameI18n.vi ?? "");
  const [nameEn, setNameEn] = useState(roomType?.nameI18n.en ?? "");
  const [maxGuests, setMaxGuests] = useState(String(roomType?.maxGuests ?? 2));
  const [rate, setRate] = useState<number | null>(roomType?.nightlyRateGrossVnd ?? null);
  const [active, setActive] = useState(roomType?.active ?? true);
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

  // Server field name -> local input name (nameI18n and nameI18n.* are the Vietnamese name input).
  const serverField =
    error instanceof ApiError && error.field
      ? error.field.startsWith("nameI18n")
        ? "nameVi"
        : LOCAL_FIELDS.find((f) => f === error.field)
      : undefined;
  const fieldError = (name: string): string | undefined =>
    localErrors[name] ?? (serverField === name ? describeError(error, t) : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!code.trim()) errs.code = t("hotel.rooms.required");
    if (!nameVi.trim()) errs.nameVi = t("hotel.rooms.required");
    const guests = Number(maxGuests);
    if (!Number.isInteger(guests) || guests < 1) errs.maxGuests = t("hotel.rooms.invalidNumber");
    if (rate == null) errs.nightlyRateGrossVnd = t("hotel.rooms.invalidRate");
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const nameI18n: Record<string, string> = { vi: nameVi.trim() };
    if (nameEn.trim()) nameI18n.en = nameEn.trim();
    const body: RoomTypeRequest = {
      code: code.trim(),
      nameI18n,
      maxGuests: guests,
      nightlyRateGrossVnd: rate as number,
      active,
    };
    setError(null);
    try {
      if (roomType) {
        await update.mutateAsync({ id: roomType.id, body, version: roomType.version });
      } else {
        await create.mutateAsync(body);
      }
      toast.success(t(roomType ? "hotel.rooms.typeUpdated" : "hotel.rooms.typeCreated"));
      onOpenChange(false);
    } catch (err) {
      setError(err);
    }
  };

  const pending = create.isPending || update.isPending;
  const showBanner = error != null && (!serverField || isVersionConflict(error));

  return (
    <DialogContent aria-describedby={undefined}>
      <DialogHeader>
        <DialogTitle>{t(roomType ? "hotel.rooms.editType" : "hotel.rooms.addType")}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-3" noValidate>
        {showBanner && (
          <ErrorNotice
            error={error}
            onReload={
              isVersionConflict(error)
                ? () => {
                    onReload();
                    onOpenChange(false);
                  }
                : undefined
            }
          />
        )}
        <div className="grid gap-1">
          <Label htmlFor="rt-code">{t("hotel.rooms.code")}</Label>
          <Input id="rt-code" value={code} onChange={(e) => setCode(e.target.value)} aria-invalid={!!fieldError("code")} />
          {fieldError("code") && <p className="text-destructive text-xs">{fieldError("code")}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rt-name-vi">{t("hotel.rooms.nameVi")}</Label>
          <Input id="rt-name-vi" value={nameVi} onChange={(e) => setNameVi(e.target.value)} aria-invalid={!!fieldError("nameVi")} />
          {fieldError("nameVi") && <p className="text-destructive text-xs">{fieldError("nameVi")}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rt-name-en">{t("hotel.rooms.nameEn")}</Label>
          <Input id="rt-name-en" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rt-max">{t("hotel.rooms.capacity")}</Label>
          <Input id="rt-max" inputMode="numeric" value={maxGuests} onChange={(e) => setMaxGuests(e.target.value)} aria-invalid={!!fieldError("maxGuests")} />
          {fieldError("maxGuests") && <p className="text-destructive text-xs">{fieldError("maxGuests")}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rt-rate">{t("hotel.rooms.nightlyRate")}</Label>
          <MoneyInput id="rt-rate" value={rate} onChange={setRate} aria-invalid={!!fieldError("nightlyRateGrossVnd")} />
          {fieldError("nightlyRateGrossVnd") && (
            <p className="text-destructive text-xs">{fieldError("nightlyRateGrossVnd")}</p>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          {t("hotel.rooms.active")}
        </label>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={pending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
