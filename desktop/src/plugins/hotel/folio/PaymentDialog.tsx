import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { describeError } from "@/api/errors";
import { MoneyInput } from "@/components/MoneyInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatVnd } from "@/lib/format/currency";
import { ErrorNotice } from "../ErrorNotice";
import { useAddPaymentMutation } from "../hooks";
import type { OtaChannel, PaymentMethod } from "../types";
import { serverFieldOf } from "./fieldError";

interface Props {
  reservationId: string;
  /** The folio balance: the server refuses a payment above it (no overpayment, no refunds). */
  balanceGrossVnd: number;
  onClose: () => void;
}

const METHODS: PaymentMethod[] = ["CASH", "CARD", "BANK_TRANSFER", "OTA"];
const CHANNELS: OtaChannel[] = ["BOOKING_COM", "AGODA", "TRIP_COM", "EXPEDIA", "TRAVELOKA", "OTHER"];
const FIELDS = ["method", "otaChannel", "reference", "amountGrossVnd"] as const;

/** Adds a payment (an OTA prepayment on a confirmed booking too). Mount it only while open. */
export function PaymentDialog({ reservationId, balanceGrossVnd, onClose }: Props) {
  const { t } = useTranslation();
  const add = useAddPaymentMutation();
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [channel, setChannel] = useState<OtaChannel | "">("");
  const [reference, setReference] = useState("");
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
    if (method === "OTA" && !channel) errs.otaChannel = t("hotel.folio.otaChannelRequired");
    if (amount == null) errs.amountGrossVnd = t("hotel.folio.invalidAmount");
    else if (amount > balanceGrossVnd) {
      errs.amountGrossVnd = t("hotel.folio.exceedsBalance", { balance: formatVnd(balanceGrossVnd) });
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    busy.current = true;
    setError(null);
    try {
      await add.mutateAsync({
        reservationId,
        body: {
          method,
          otaChannel: method === "OTA" ? (channel as OtaChannel) : null,
          reference: reference.trim() || null,
          amountGrossVnd: amount as number,
        },
      });
      toast.success(t("hotel.folio.paymentAdded"));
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
          <DialogTitle>{t("hotel.folio.addPayment")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3" noValidate>
          {error != null && !serverField && <ErrorNotice error={error} />}
          <FormField id="fp-method" label={t("hotel.folio.method")}>
            <Select
              id="fp-method"
              value={method}
              onChange={(e) => {
                setMethod(e.target.value as PaymentMethod);
                setErrors({});
              }}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`hotel.folio.methods.${m}`)}
                </option>
              ))}
            </Select>
          </FormField>
          {method === "OTA" && (
            <FormField id="fp-channel" label={t("hotel.folio.otaChannel")} error={fieldError("otaChannel")}>
              <Select
                id="fp-channel"
                value={channel}
                aria-invalid={!!fieldError("otaChannel")}
                onChange={(e) => {
                  setChannel(e.target.value as OtaChannel | "");
                  setErrors({});
                }}
              >
                <option value="">{t("hotel.newReservation.choose")}</option>
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {t(`hotel.newReservation.channels.${c}`)}
                  </option>
                ))}
              </Select>
            </FormField>
          )}
          <FormField id="fp-reference" label={t("hotel.folio.reference")} error={fieldError("reference")}>
            <Input id="fp-reference" maxLength={64} value={reference} onChange={(e) => setReference(e.target.value)} />
          </FormField>
          <FormField id="fp-amount" label={t("hotel.folio.amount")} error={fieldError("amountGrossVnd")}>
            <MoneyInput
              id="fp-amount"
              value={amount}
              onChange={(v) => {
                setAmount(v);
                setErrors({});
              }}
              aria-invalid={!!fieldError("amountGrossVnd")}
            />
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
