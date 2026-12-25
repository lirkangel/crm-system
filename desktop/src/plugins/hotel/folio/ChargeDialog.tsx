import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { describeError } from "@/api/errors";
import { MoneyInput } from "@/components/MoneyInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ErrorNotice } from "../ErrorNotice";
import { useAddChargeMutation } from "../hooks";
import { serverFieldOf } from "./fieldError";

interface Props {
  reservationId: string;
  onClose: () => void;
}

const FIELDS = ["description", "amountGrossVnd"] as const;

/** Adds an extra charge to a checked-in stay's folio. Mount it only while open. */
export function ChargeDialog({ reservationId, onClose }: Props) {
  const { t } = useTranslation();
  const add = useAddChargeMutation();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);

  const serverField = serverFieldOf(error, FIELDS);
  const fieldError = (name: string) => errors[name] ?? (serverField === name ? describeError(error, t) : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const errs: Record<string, string> = {};
    if (!description.trim()) errs.description = t("hotel.folio.required");
    if (amount == null) errs.amountGrossVnd = t("hotel.folio.invalidAmount");
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    busy.current = true;
    setError(null);
    try {
      await add.mutateAsync({
        reservationId,
        body: { description: description.trim(), amountGrossVnd: amount as number },
      });
      toast.success(t("hotel.folio.chargeAdded"));
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      busy.current = false;
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("hotel.folio.addCharge")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3" noValidate>
          {error != null && !serverField && <ErrorNotice error={error} />}
          <FormField id="fc-description" label={t("hotel.folio.description")} error={fieldError("description")}>
            <Input
              id="fc-description"
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={!!fieldError("description")}
            />
          </FormField>
          <FormField id="fc-amount" label={t("hotel.folio.amount")} error={fieldError("amountGrossVnd")}>
            <MoneyInput id="fc-amount" value={amount} onChange={setAmount} aria-invalid={!!fieldError("amountGrossVnd")} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={add.isPending}>
              {t("hotel.folio.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
