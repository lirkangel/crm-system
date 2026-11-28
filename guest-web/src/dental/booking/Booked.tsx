import { useTranslation } from "react-i18next";
import type { BookingReceipt } from "@/api/booking";
import { formatStartsAt } from "./model";

export function Booked({ receipt }: { receipt: BookingReceipt }) {
  const { t } = useTranslation();
  const when = formatStartsAt(receipt.startsAt);
  return (
    <section role="status" className="space-y-3 rounded-lg border border-green-300 bg-green-50 p-5 text-center">
      <h2 className="font-semibold text-green-900">{t("booking.booked.title")}</h2>
      <p className="text-sm text-green-900">{t("booking.booked.reference")}</p>
      <p className="text-3xl font-bold tracking-wider text-green-900">{receipt.reference}</p>
      <p className="text-green-900">{t("booking.details.chosen", { time: when.time, date: when.date })}</p>
      <p className="rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-900">{t("booking.booked.notConfirmed")}</p>
      <p className="text-sm text-green-900">{t("booking.booked.contact")}</p>
    </section>
  );
}
