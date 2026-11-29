import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { describeError } from "@/api/errors";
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
import { Textarea } from "@/components/ui/textarea";
import { formatVnd } from "@/lib/format/currency";
import { ErrorNotice } from "../ErrorNotice";
import { useVoidChargeMutation, useVoidPaymentMutation } from "../hooks";
import { serverFieldOf } from "./fieldError";

export interface VoidTarget {
  kind: "charge" | "payment";
  id: string;
  /** What the staff sees on the folio row (a charge's description, a payment's method and reference). */
  name: string;
  amountGrossVnd: number;
}

interface Props {
  reservationId: string;
  target: VoidTarget;
  onClose: () => void;
}

/** Voids one folio line with a reason (the line stays on the folio). Mount it only while open. */
export function VoidDialog({ reservationId, target, onClose }: Props) {
  const { t } = useTranslation();
  const voidCharge = useVoidChargeMutation();
  const voidPayment = useVoidPaymentMutation();
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const pending = voidCharge.isPending || voidPayment.isPending;

  const serverField = serverFieldOf(error, ["reason"]);
  const reasonError = localError ?? (serverField ? describeError(error, t) : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    if (!reason.trim()) {
      setLocalError(t("hotel.folio.reasonRequired"));
      return;
    }
    setLocalError(null);
    setError(null);
    busy.current = true;
    const body = { reason: reason.trim() };
    try {
      if (target.kind === "charge") {
        await voidCharge.mutateAsync({ reservationId, chargeId: target.id, body });
      } else {
        await voidPayment.mutateAsync({ reservationId, paymentId: target.id, body });
      }
      toast.success(t("hotel.folio.voidDone"));
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      busy.current = false;
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("hotel.folio.voidTitle")}</DialogTitle>
          <DialogDescription>{t("hotel.folio.voidBody")}</DialogDescription>
        </DialogHeader>
        <p className="text-sm font-medium" data-testid="void-line">
          {t("hotel.folio.voidLine", { name: target.name, amount: formatVnd(target.amountGrossVnd) })}
        </p>
        <form onSubmit={submit} className="grid gap-3" noValidate>
          {error != null && !serverField && <ErrorNotice error={error} />}
          <div className="grid gap-1">
            <Label htmlFor="fv-reason">{t("hotel.folio.reason")}</Label>
            <Textarea
              id="fv-reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={!!reasonError}
            />
            {reasonError && <p className="text-destructive text-xs">{reasonError}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("hotel.folio.voidKeep")}
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {t("hotel.folio.voidSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
