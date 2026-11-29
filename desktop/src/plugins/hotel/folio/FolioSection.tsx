import { useState } from "react";
import { useTranslation } from "react-i18next";

import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTimeVn } from "@/lib/format/date";
import { formatVnd } from "@/lib/format/currency";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { useFolio } from "../hooks";
import type { FolioPaymentView } from "../types";
import { ChargeDialog } from "./ChargeDialog";
import { PaymentDialog } from "./PaymentDialog";
import { VoidDialog, type VoidTarget } from "./VoidDialog";

/**
 * The folio of a reservation: room charge, extra charges, payments, totals and balance. Writes follow the server:
 * charges only while CHECKED_IN, payments while CONFIRMED (OTA prepayment) or CHECKED_IN, and never beyond the
 * balance; voids follow the same status rules. Renders nothing without hotel.folio.read.
 */
export function FolioSection({ reservationId }: { reservationId: string }) {
  const { t } = useTranslation();
  const { currentUser } = useCurrentUser();
  const canRead = hasPermission(currentUser, "hotel.folio.read");
  const folio = useFolio(reservationId, canRead);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);

  if (!canRead) return null;
  // A failed background refresh keeps the loaded folio (and any open dialog) with a banner above it.
  if (failedWithoutData(folio)) {
    return (
      <section className="grid gap-2">
        <h2 className="text-base font-semibold">{t("hotel.folio.title")}</h2>
        <ErrorNotice error={folio.error} onReload={() => void folio.refetch()} />
      </section>
    );
  }
  const f = folio.data;
  if (!f) {
    return (
      <div role="status" className="text-muted-foreground text-sm">
        {t("common.loading")}
      </div>
    );
  }

  const checkedIn = f.status === "CHECKED_IN";
  const paymentsOpen = checkedIn || f.status === "CONFIRMED";
  const canCharge = checkedIn && hasPermission(currentUser, "hotel.folio.charge");
  const canPay = paymentsOpen && hasPermission(currentUser, "hotel.folio.pay");
  const canAddPayment = canPay && f.balanceGrossVnd > 0;
  const paymentName = (p: FolioPaymentView) =>
    [t(`hotel.folio.methods.${p.method}`), p.reference].filter(Boolean).join(" ");

  return (
    <section className="grid gap-4">
      <h2 className="text-base font-semibold">{t("hotel.folio.title")}</h2>
      <StaleDataNotice query={folio} />

      <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Total label={t("hotel.folio.roomCharge")} value={formatVnd(f.roomChargeGrossVnd)} />
        <Total label={t("hotel.folio.chargesTotal")} value={formatVnd(f.chargesTotalGrossVnd)} />
        <Total label={t("hotel.folio.paymentsTotal")} value={formatVnd(f.paymentsTotalGrossVnd)} />
        <div className="grid gap-0.5">
          <dt className="text-muted-foreground text-xs">{t("hotel.folio.balance")}</dt>
          <dd
            data-testid="folio-balance"
            className={`text-base font-semibold ${f.balanceGrossVnd !== 0 && paymentsOpen ? "text-destructive" : ""}`}
          >
            {formatVnd(f.balanceGrossVnd)}
          </dd>
        </div>
      </dl>

      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">{t("hotel.folio.charges")}</h3>
          {canCharge && (
            <Button type="button" size="sm" variant="outline" onClick={() => setChargeOpen(true)}>
              {t("hotel.folio.addCharge")}
            </Button>
          )}
        </div>
        {f.charges.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("hotel.folio.noCharges")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("hotel.folio.description")}</TableHead>
                <TableHead>{t("hotel.folio.amount")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {f.charges.map((c) => (
                <TableRow key={c.id} className={c.voidedAt ? "text-muted-foreground line-through" : undefined}>
                  <TableCell>
                    <div>{c.description}</div>
                    <div className="text-muted-foreground text-xs">{formatDateTimeVn(c.createdAt)}</div>
                    {c.voidedAt && (
                      <div className="text-xs">{t("hotel.folio.voidedReason", { reason: c.voidReason ?? "" })}</div>
                    )}
                  </TableCell>
                  <TableCell>{formatVnd(c.amountGrossVnd)}</TableCell>
                  <TableCell className="text-right">
                    {canCharge && !c.voidedAt && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        // The server refuses a void that would leave the folio overpaid; say so up front.
                        disabled={f.balanceGrossVnd - c.amountGrossVnd < 0}
                        title={f.balanceGrossVnd - c.amountGrossVnd < 0 ? t("hotel.folio.voidBlocked") : undefined}
                        aria-label={t("hotel.folio.voidChargeLabel", { name: c.description })}
                        onClick={() =>
                          setVoidTarget({ kind: "charge", id: c.id, name: c.description, amountGrossVnd: c.amountGrossVnd })
                        }
                      >
                        {t("hotel.folio.void")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">{t("hotel.folio.payments")}</h3>
          {canAddPayment && (
            <Button type="button" size="sm" variant="outline" onClick={() => setPaymentOpen(true)}>
              {t("hotel.folio.addPayment")}
            </Button>
          )}
        </div>
        {f.payments.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("hotel.folio.noPayments")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("hotel.folio.method")}</TableHead>
                <TableHead>{t("hotel.folio.reference")}</TableHead>
                <TableHead>{t("hotel.folio.amount")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {f.payments.map((p) => (
                <TableRow key={p.id} className={p.voidedAt ? "text-muted-foreground line-through" : undefined}>
                  <TableCell>
                    <div>
                      {t(`hotel.folio.methods.${p.method}`)}
                      {p.otaChannel && ` · ${t(`hotel.newReservation.channels.${p.otaChannel}`)}`}
                    </div>
                    <div className="text-muted-foreground text-xs">{formatDateTimeVn(p.createdAt)}</div>
                    {p.voidedAt && (
                      <div className="text-xs">{t("hotel.folio.voidedReason", { reason: p.voidReason ?? "" })}</div>
                    )}
                  </TableCell>
                  <TableCell>{p.reference}</TableCell>
                  <TableCell>{formatVnd(p.amountGrossVnd)}</TableCell>
                  <TableCell className="text-right">
                    {canPay && !p.voidedAt && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={t("hotel.folio.voidPaymentLabel", { name: paymentName(p) })}
                        onClick={() =>
                          setVoidTarget({ kind: "payment", id: p.id, name: paymentName(p), amountGrossVnd: p.amountGrossVnd })
                        }
                      >
                        {t("hotel.folio.void")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {chargeOpen && canCharge && <ChargeDialog reservationId={reservationId} onClose={() => setChargeOpen(false)} />}
      {paymentOpen && canAddPayment && (
        <PaymentDialog
          reservationId={reservationId}
          balanceGrossVnd={f.balanceGrossVnd}
          onClose={() => setPaymentOpen(false)}
        />
      )}
      {voidTarget && (voidTarget.kind === "charge" ? canCharge : canPay) && (
        <VoidDialog reservationId={reservationId} target={voidTarget} onClose={() => setVoidTarget(null)} />
      )}
    </section>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}
