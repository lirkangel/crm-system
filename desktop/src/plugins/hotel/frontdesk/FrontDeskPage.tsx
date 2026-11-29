import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ReservationTable, type ReservationRow } from "../components/ReservationRows";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { useFrontDesk } from "../hooks";
import { useHotelBusinessToday } from "../today";
import type { FrontDeskKind } from "../types";

const KINDS: { kind: FrontDeskKind; labelKey: string }[] = [
  { kind: "arrivals", labelKey: "hotel.frontDesk.arrivals" },
  { kind: "in-house", labelKey: "hotel.frontDesk.inHouse" },
  { kind: "departures", labelKey: "hotel.frontDesk.departures" },
];

export function FrontDeskPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentUser } = useCurrentUser();
  const canCreate = hasPermission(currentUser, "hotel.reservations.create");
  const [kind, setKind] = useState<FrontDeskKind>("arrivals");
  // The business date (06:00 cutoff), re-read every minute: until the staff picks a date, the board follows it.
  const today = useHotelBusinessToday();
  const [picked, setPicked] = useState("");
  const date = picked || today;
  // Sent only when it differs from today, so the server applies its own notion of "today".
  const dateParam = date === today ? undefined : date;

  return (
    <div className="grid gap-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{t("hotel.frontDesk.title")}</h1>
        {canCreate && (
          <Button onClick={() => navigate("/hotel/reservations/new")}>
            {t("hotel.frontDesk.newReservation")}
          </Button>
        )}
      </div>
      <Tabs value={kind} onValueChange={(v) => setKind(v as FrontDeskKind)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            {KINDS.map((k) => (
              <TabsTrigger key={k.kind} value={k.kind}>
                {t(k.labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
          {kind !== "in-house" && (
            <label className="flex items-center gap-2 text-sm">
              {t("hotel.frontDesk.date")}
              <Input
                type="date"
                value={date}
                onChange={(e) => setPicked(e.target.value === today ? "" : e.target.value)}
                className="w-44"
              />
            </label>
          )}
        </div>
        {KINDS.map((k) => (
          <TabsContent key={k.kind} value={k.kind}>
            <FrontDeskList kind={k.kind} caption={t(k.labelKey)} date={dateParam} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function FrontDeskList({
  kind,
  caption,
  date,
}: {
  kind: FrontDeskKind;
  caption: string;
  date: string | undefined;
}) {
  const { t } = useTranslation();
  const q = useFrontDesk(kind, date);
  if (failedWithoutData(q)) return <ErrorNotice error={q.error} onReload={() => void q.refetch()} />;
  if (q.isLoading) {
    return (
      <div role="status" className="text-muted-foreground text-sm">
        {t("common.loading")}
      </div>
    );
  }
  const rows: ReservationRow[] = (q.data ?? []).map((e) => {
    const flags: string[] = [];
    if (e.late) flags.push(t("hotel.frontDesk.late"));
    if (e.overdue) flags.push(t("hotel.frontDesk.overdue"));
    if (e.preArrivalAdults > 0) {
      flags.push(t("hotel.frontDesk.preArrival", { count: e.preArrivalAdults }));
    }
    return { reservation: e.reservation, flags };
  });
  return (
    <div className="grid gap-2">
      <StaleDataNotice query={q} />
      <ReservationTable caption={caption} rows={rows} emptyText={t("hotel.frontDesk.empty")} />
    </div>
  );
}
