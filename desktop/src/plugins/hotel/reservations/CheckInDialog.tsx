import { useState, type FormEvent } from "react";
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
import { useCheckInMutation, useRooms } from "../hooks";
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

/** Records every adult's identity and checks a CONFIRMED reservation in, optionally into another room. */
export function CheckInDialog({ reservation, submissions = [], initialSubmissionId, onDone }: Props) {
  const { t } = useTranslation();
  return (
    <Dialog open onOpenChange={(open) => !open && onDone()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("hotel.checkIn.title")}</DialogTitle>
          <DialogDescription>
            {t("hotel.checkIn.description", { code: reservation.code, room: reservation.roomNumber })}
          </DialogDescription>
        </DialogHeader>
        <CheckInForm
          reservation={reservation}
          submissions={submissions}
          initialSubmissionId={initialSubmissionId}
          onDone={onDone}
        />
      </DialogContent>
    </Dialog>
  );
}

function initialBlocks(
  adults: number,
  submissions: PreArrivalGuestView[],
  initialId: string | undefined,
): IdentityBlockValue[] {
  const blocks: IdentityBlockValue[] = Array.from({ length: adults }, () => ({
    form: emptyIdentity(),
    scanId: null,
    submissionId: null,
  }));
  const chosen = submissions.find((s) => s.id === initialId);
  const next = blocks.findIndex((b) => isEmptyIdentity(b.form) && b.scanId === null);
  if (chosen && next >= 0) {
    blocks[next] = { form: identityFrom(chosen), scanId: chosen.idScanId, submissionId: chosen.id };
  }
  return blocks;
}

function CheckInForm({ reservation, submissions, initialSubmissionId, onDone }: Omit<Props, "submissions"> & {
  submissions: PreArrivalGuestView[];
}) {
  const { t } = useTranslation();
  const { currentUser } = useCurrentUser();
  const checkIn = useCheckInMutation();
  const canReadRooms = hasPermission(currentUser, "hotel.rooms.read");
  const rooms = useRooms(canReadRooms);
  const [blocks, setBlocks] = useState(() =>
    initialBlocks(Math.max(reservation.adults, 1), submissions, initialSubmissionId),
  );
  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<IdentityErrors[]>([]);
  const [busy, setBusy] = useState<boolean[]>([]);

  // A swap only goes to an in-service room of the booked room type; without the room list there is no swap.
  const booked = rooms.data?.find((r) => r.id === reservation.roomId);
  const swapTargets = booked
    ? (rooms.data ?? []).filter((r) => r.roomTypeId === booked.roomTypeId && r.inService && r.id !== booked.id)
    : [];

  const serverErrors = serverIdentityErrors(error);
  const targeted = serverErrors !== null && Object.keys(serverErrors).some((i) => Number(i) < blocks.length);
  const errorsFor = (index: number): IdentityErrors => ({ ...serverErrors?.[index], ...localErrors[index] });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = blocks.map((b) => validateIdentity(b.form, t));
    setLocalErrors(errs);
    if (errs.some((x) => Object.keys(x).length > 0)) return;
    setError(null);
    try {
      await checkIn.mutateAsync({
        reservationId: reservation.id,
        body: {
          adults: blocks.map((b) => toStayGuestRequest(b.form, b.scanId)),
          ...(roomId && { roomId }),
        },
      });
      toast.success(t("hotel.checkIn.done"));
      onDone();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {error != null && (!targeted || isVersionConflict(error)) && (
        <ErrorNotice error={error} onReload={isVersionConflict(error) ? onDone : undefined} />
      )}
      {rooms.error && <ErrorNotice error={rooms.error} onReload={() => void rooms.refetch()} />}
      {blocks.map((block, i) => (
        <IdentityBlock
          key={i}
          reservationId={reservation.id}
          index={i}
          value={block}
          errors={errorsFor(i)}
          submissions={submissions.filter(
            (s) => s.id === block.submissionId || !blocks.some((b) => b.submissionId === s.id),
          )}
          onBusy={(b) => setBusy((list) => Object.assign([...list], { [i]: b }))}
          onChange={(update) => setBlocks((list) => list.map((b, j) => (j === i ? update(b) : b)))}
        />
      ))}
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
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" disabled={checkIn.isPending || busy.some(Boolean)}>
          {t("hotel.checkIn.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
