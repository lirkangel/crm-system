import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";
import { ReservationTable } from "../components/ReservationRows";
import { ErrorNotice } from "../ErrorNotice";
import { useReservations } from "../hooks";
import { addDays, hotelToday } from "../today";

const DEFAULT_RANGE_DAYS = 30;

export function ReservationsPage() {
  const { t } = useTranslation();
  const today = hotelToday();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, DEFAULT_RANGE_DAYS));
  // The API needs both dates; wait until both are filled in and ordered.
  const valid = !!from && !!to && from <= to;
  const q = useReservations(from, to, valid);

  return (
    <div className="grid gap-4 p-6">
      <h1 className="text-xl font-semibold">{t("hotel.reservations.title")}</h1>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          {t("hotel.reservations.from")}
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-44" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          {t("hotel.reservations.to")}
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-44" />
        </label>
      </div>
      {!valid ? (
        <p className="text-muted-foreground text-sm">{t("hotel.reservations.invalidRange")}</p>
      ) : q.error ? (
        <ErrorNotice error={q.error} onReload={() => void q.refetch()} />
      ) : q.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (
        <ReservationTable
          caption={t("hotel.reservations.title")}
          rows={(q.data ?? []).map((reservation) => ({ reservation }))}
          emptyText={t("hotel.reservations.empty")}
        />
      )}
    </div>
  );
}
