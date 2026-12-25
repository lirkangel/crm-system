import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";
import { ReservationTable } from "../components/ReservationRows";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { useReservations } from "../hooks";
import { addDays, hasFullYear, hotelBusinessToday } from "../today";

const DEFAULT_RANGE_DAYS = 30;

export function ReservationsPage() {
  const { t } = useTranslation();
  // Starts from the desk's business date (06:00 cutoff), like the front desk.
  const [from, setFrom] = useState(() => hotelBusinessToday());
  const [to, setTo] = useState(() => addDays(hotelBusinessToday(), DEFAULT_RANGE_DAYS));
  // The API needs both dates; wait until both are filled in (no half-typed year) and ordered.
  const valid = hasFullYear(from) && hasFullYear(to) && from <= to;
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
      ) : failedWithoutData(q) ? (
        <ErrorNotice error={q.error} onReload={() => void q.refetch()} />
      ) : q.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (
        <>
          <StaleDataNotice query={q} />
          <ReservationTable
            caption={t("hotel.reservations.title")}
            rows={(q.data ?? []).map((reservation) => ({ reservation }))}
            emptyText={t("hotel.reservations.empty")}
          />
        </>
      )}
    </div>
  );
}
