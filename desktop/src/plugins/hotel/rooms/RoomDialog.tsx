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
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ErrorNotice } from "../ErrorNotice";
import { useCreateRoomMutation, useUpdateRoomMutation } from "../hooks";
import type { RoomRequest, RoomTypeView, RoomView } from "../types";
import { roomTypeName } from "./roomTypeName";

const LOCAL_FIELDS = ["number", "roomTypeId", "floor"];

interface Props {
  room?: RoomView;
  roomTypes: RoomTypeView[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReload: () => void;
}

export function RoomDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <RoomForm {...props} />}
    </Dialog>
  );
}

function RoomForm({ room, roomTypes, onOpenChange, onReload }: Props) {
  const { t, i18n } = useTranslation();
  const create = useCreateRoomMutation();
  const update = useUpdateRoomMutation();
  const [number, setNumber] = useState(room?.number ?? "");
  const [roomTypeId, setRoomTypeId] = useState(room?.roomTypeId ?? roomTypes[0]?.id ?? "");
  const [floor, setFloor] = useState(room?.floor == null ? "" : String(room.floor));
  const [inService, setInService] = useState(room?.inService ?? true);
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

  const serverField =
    error instanceof ApiError && error.field
      ? LOCAL_FIELDS.find((f) => f === error.field)
      : undefined;
  const fieldError = (name: string): string | undefined =>
    localErrors[name] ?? (serverField === name ? describeError(error, t) : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!number.trim()) errs.number = t("hotel.rooms.required");
    if (!roomTypeId) errs.roomTypeId = t("hotel.rooms.required");
    const floorValue = floor.trim() === "" ? null : Number(floor);
    if (floorValue !== null && !Number.isInteger(floorValue)) errs.floor = t("hotel.rooms.invalidNumber");
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const body: RoomRequest = { number: number.trim(), roomTypeId, floor: floorValue, inService };
    setError(null);
    try {
      if (room) {
        await update.mutateAsync({ id: room.id, body, version: room.version });
      } else {
        await create.mutateAsync(body);
      }
      toast.success(t(room ? "hotel.rooms.roomUpdated" : "hotel.rooms.roomCreated"));
      onOpenChange(false);
    } catch (err) {
      setError(err);
    }
  };

  const showBanner = error != null && (!serverField || isVersionConflict(error));

  return (
    <DialogContent aria-describedby={undefined}>
      <DialogHeader>
        <DialogTitle>{t(room ? "hotel.rooms.editRoom" : "hotel.rooms.addRoom")}</DialogTitle>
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
        <FormField id="room-number" label={t("hotel.rooms.number")} error={fieldError("number")}>
          <Input id="room-number" value={number} onChange={(e) => setNumber(e.target.value)} aria-invalid={!!fieldError("number")} />
        </FormField>
        <FormField id="room-type" label={t("hotel.rooms.type")} error={fieldError("roomTypeId")}>
          <Select id="room-type" value={roomTypeId} onChange={(e) => setRoomTypeId(e.target.value)} aria-invalid={!!fieldError("roomTypeId")}>
            {roomTypes.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {roomTypeName(rt, i18n.language)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="room-floor" label={t("hotel.rooms.floor")} error={fieldError("floor")}>
          <Input id="room-floor" inputMode="numeric" value={floor} onChange={(e) => setFloor(e.target.value)} aria-invalid={!!fieldError("floor")} />
        </FormField>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={inService} onChange={(e) => setInService(e.target.checked)} />
          {t("hotel.rooms.inService")}
        </label>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
