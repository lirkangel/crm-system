import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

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
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ErrorNotice } from "../ErrorNotice";
import { useCheckInMutation, useReloadOnStaleStatus, useRooms, useRoomTypes } from "../hooks";
import type { PreArrivalGuestView, ReservationView } from "../types";
import { IdentityBlock, type IdentityBlockValue } from "./IdentityBlock";
import {
  emptyIdentity,
  serverIdentityErrors,
  identityFrom,
  isEmptyIdentity,
  toStayGuestRequest,
  validateIdentity,
  type IdentityErrors,
} from "./identity";

interface Props {
  reservation: ReservationView;
  /** Everything the guests submitted online; each block can be filled from one (a submission serves one block). */
  submissions?: PreArrivalGuestView[];
  /** A submission to put into the first empty block when the dialog opens. */
  initialSubmissionId?: string;
  /** Called when the dialog closes, after a check-in or without one. */
  onDone: () => void;
}

/** One adult's block; `key` stays with the block when another one is removed, so its upload state does too. */
interface Block {
  key: number;
  value: IdentityBlockValue;
}

const emptyBlock = (): IdentityBlockValue => ({ form: emptyIdentity(), scanId: null, submissionId: null });

function initialBlocks(
  adults: number,
  submissions: PreArrivalGuestView[],
  initialId: string | undefined,
): Block[] {
  const values: IdentityBlockValue[] = Array.from({ length: adults }, emptyBlock);
  const chosen = submissions.find((s) => s.id === initialId);
  const next = values.findIndex((b) => isEmptyIdentity(b.form) && b.scanId === null);
  if (chosen && next >= 0) {
    values[next] = { form: identityFrom(chosen), scanId: chosen.idScanId, submissionId: chosen.id };
  }
  return values.map((value, key) => ({ key, value }));
}

const hasData = (b: IdentityBlockValue) => !isEmptyIdentity(b.form) || b.scanId !== null || b.submissionId !== null;

/**
 * Records every adult's identity and checks a CONFIRMED reservation in, optionally into another room. Starts with
 * one block per booked adult; the staff adds or removes guests to match who actually arrived (at least one, at
 * most the room type's capacity when known; the server checks it either way). Typed identity data is never thrown
 * away by a stray click: the overlay does not close it, and Escape or Cancel asks first when something was entered.
 */
export function CheckInDialog({ reservation, submissions = [], initialSubmissionId, onDone }: Props) {
  const { t } = useTranslation();
  const { currentUser } = useCurrentUser();
  const checkIn = useCheckInMutation();
  const reloadOnStaleStatus = useReloadOnStaleStatus();
  const canReadRooms = hasPermission(currentUser, "hotel.rooms.read");
  const rooms = useRooms(canReadRooms);
  const roomTypes = useRoomTypes(canReadRooms);
  const initialCount = Math.max(reservation.adults, 1);
  const [blocks, setBlocks] = useState(() => initialBlocks(initialCount, submissions, initialSubmissionId));
  const nextKey = useRef(initialCount);
  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<Record<number, IdentityErrors>>({});
  const [busy, setBusy] = useState<Record<number, boolean>>({});
  const [confirmingClose, setConfirmingClose] = useState(false);

  // A swap only goes to an in-service room of the booked room type; without the room list there is no swap.
  const booked = rooms.data?.find((r) => r.id === reservation.roomId);
  const swapTargets = booked
    ? (rooms.data ?? []).filter((r) => r.roomTypeId === booked.roomTypeId && r.inService && r.id !== booked.id)
    : [];
  const maxGuests = booked ? roomTypes.data?.find((rt) => rt.id === booked.roomTypeId)?.maxGuests : undefined;
  const canAdd = maxGuests === undefined || blocks.length < maxGuests;
  const anyBusy = Object.values(busy).some(Boolean);

  const serverErrors = serverIdentityErrors(error);
  const targeted = serverErrors !== null && Object.keys(serverErrors).some((i) => Number(i) < blocks.length);
  const errorsFor = (index: number, key: number): IdentityErrors => ({
    ...serverErrors?.[index],
    ...localErrors[key],
  });

  const dirty = roomId !== "" || blocks.some((b) => hasData(b.value));
  const requestClose = () => {
    if (checkIn.isPending) return;
    if (dirty) setConfirmingClose(true);
    else onDone();
  };

  const addGuest = () => {
    const key = nextKey.current++;
    setBlocks((list) => [...list, { key, value: emptyBlock() }]);
    // Server messages point at adult positions, which just moved.
    setError(null);
  };
  const removeGuest = (key: number) => {
    setBlocks((list) => (list.length > 1 ? list.filter((b) => b.key !== key) : list));
    setLocalErrors((map) => {
      const rest = { ...map };
      delete rest[key];
      return rest;
    });
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<number, IdentityErrors> = {};
    for (const b of blocks) errs[b.key] = validateIdentity(b.value.form, t);
    setLocalErrors(errs);
    if (Object.values(errs).some((x) => Object.keys(x).length > 0)) return;
    setError(null);
    try {
      await checkIn.mutateAsync({
        reservationId: reservation.id,
        body: {
          adults: blocks.map((b) => toStayGuestRequest(b.value.form, b.value.scanId)),
          ...(roomId && { roomId }),
        },
      });
      toast.success(t("hotel.checkIn.done"));
      onDone();
    } catch (err) {
      setError(err);
      reloadOnStaleStatus(reservation.id, err);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && requestClose()}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        // A click beside the dialog must not throw away every adult's identity data.
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{t("hotel.checkIn.title")}</DialogTitle>
          <DialogDescription>
            {t("hotel.checkIn.description", { code: reservation.code, room: reservation.roomNumber })}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          {error != null && (!targeted || isVersionConflict(error)) && (
            <ErrorNotice error={error} onReload={isVersionConflict(error) ? onDone : undefined} />
          )}
          {rooms.error && <ErrorNotice error={rooms.error} onReload={() => void rooms.refetch()} />}
          {blocks.map((block, i) => (
            <IdentityBlock
              key={block.key}
              reservationId={reservation.id}
              index={i}
              value={block.value}
              errors={errorsFor(i, block.key)}
              submissions={submissions.filter(
                (s) => s.id === block.value.submissionId || !blocks.some((b) => b.value.submissionId === s.id),
              )}
              onBusy={(b) => setBusy((map) => ({ ...map, [block.key]: b }))}
              onChange={(update) =>
                setBlocks((list) => list.map((b) => (b.key === block.key ? { ...b, value: update(b.value) } : b)))
              }
              onRemove={blocks.length > 1 && !busy[block.key] ? () => removeGuest(block.key) : undefined}
            />
          ))}
          <div className="flex flex-wrap items-center gap-3">
            {canAdd && (
              <Button type="button" size="sm" variant="outline" onClick={addGuest}>
                {t("hotel.checkIn.addGuest")}
              </Button>
            )}
            {blocks.length !== reservation.adults && (
              <span className="text-muted-foreground text-xs">
                {t("hotel.checkIn.guestCount", { count: blocks.length, booked: reservation.adults })}
              </span>
            )}
          </div>
          {swapTargets.length > 0 && (
            <div className="grid gap-1">
              <Label htmlFor="ci-room">{t("hotel.checkIn.changeRoom")}</Label>
              <Select id="ci-room" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                <option value="">{t("hotel.checkIn.keepRoom", { room: reservation.roomNumber })}</option>
                {swapTargets.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.number}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {confirmingClose ? (
            <div role="alert" className="grid gap-3 rounded-md border p-3 text-sm">
              <p>{t("hotel.checkIn.discardQuestion")}</p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setConfirmingClose(false)}>
                  {t("hotel.checkIn.keepEditing")}
                </Button>
                <Button type="button" variant="destructive" onClick={onDone}>
                  {t("hotel.checkIn.discard")}
                </Button>
              </div>
            </div>
          ) : (
            <DialogFooter>
              <Button type="button" variant="outline" onClick={requestClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={checkIn.isPending || anyBusy}>
                {t("hotel.checkIn.submit")}
              </Button>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
