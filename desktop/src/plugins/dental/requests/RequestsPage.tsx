import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fromState } from "@/lib/navigation/backLink";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { displayDate } from "@/plugins/hotel/today";
import { clinicDate, clinicTimeOfDay } from "../clinicTime";
import { useBookingRequests } from "../hooks";
import type { BookingRequestFilter, BookingStatus } from "../types";
import { RequestStatusBadge } from "./RequestStatusBadge";

const STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "DECLINED", "EXPIRED"];

/** Online booking requests by status, optionally within a range of clinic dates; a row opens the request. */
export function RequestsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // The view lives in the URL, so coming back from a request restores the tab and dates.
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get("status");
  const status: BookingStatus = STATUSES.find((s) => s === rawStatus) ?? "PENDING";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const filter: BookingRequestFilter = { status, ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const requests = useBookingRequests(filter);
  const rows = [...(requests.data ?? [])].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const open = (id: string) =>
    navigate(`/dental/requests/${id}`, { state: fromState(location.pathname, location.search) });

  return (
    <div className="grid gap-4 p-6">
      <h1 className="text-xl font-semibold">{t("dental.requests.title")}</h1>
      <Tabs value={status} onValueChange={(v) => setParam("status", v)}>
        <TabsList>
          {STATUSES.map((s) => (
            <TabsTrigger key={s} value={s}>
              {t(`dental.requests.tabs.${s}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          {t("dental.requests.from")}
          <Input type="date" value={from} onChange={(e) => setParam("from", e.target.value)} className="w-44" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          {t("dental.requests.to")}
          <Input type="date" value={to} onChange={(e) => setParam("to", e.target.value)} className="w-44" />
        </label>
      </div>
      {failedWithoutData(requests) ? (
        <ErrorNotice error={requests.error} onReload={() => void requests.refetch()} />
      ) : requests.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (
        <div className="grid gap-2">
          <StaleDataNotice query={requests} />
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("dental.requests.empty")}</p>
          ) : (
            <Table aria-label={t("dental.requests.caption")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dental.requests.reference")}</TableHead>
                  <TableHead>{t("dental.requests.requestedAt")}</TableHead>
                  <TableHead>{t("dental.requests.name")}</TableHead>
                  <TableHead>{t("dental.requests.dateOfBirth")}</TableHead>
                  <TableHead>{t("dental.requests.reason")}</TableHead>
                  <TableHead>{t("dental.appointments.statusColumn")}</TableHead>
                  <TableHead>{t("dental.requests.createdAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow
                    key={r.id}
                    tabIndex={0}
                    className="cursor-pointer"
                    onClick={() => open(r.id)}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && e.key === "Enter") open(r.id);
                    }}
                  >
                    <TableCell className="text-xs">{r.reference}</TableCell>
                    <TableCell className="font-medium">
                      {displayDate(clinicDate(r.startsAt))} {clinicTimeOfDay(r.startsAt)}
                      <span className="text-muted-foreground ml-1 text-xs">
                        {t("dental.appointments.minutes", { count: r.durationMinutes })}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div>{r.fullName}</div>
                      <div className="text-muted-foreground text-xs">{r.phone}</div>
                    </TableCell>
                    <TableCell>{displayDate(r.dateOfBirth)}</TableCell>
                    <TableCell>{t(`dental.appointment.previsit.reasonCodes.${r.reasonCode}`)}</TableCell>
                    <TableCell>
                      <RequestStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {displayDate(clinicDate(r.createdAt))} {clinicTimeOfDay(r.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
    </div>
  );
}
