import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fromState } from "@/lib/navigation/backLink";
import { clinicTimeOfDay, hasStarted } from "../clinicTime";
import type { AppointmentView } from "../types";
import { AppointmentStatusBadge } from "./AppointmentStatusBadge";

interface AppointmentTableProps {
  caption: string;
  /** Shown in the order given; the caller sorts. */
  appointments: AppointmentView[];
  emptyText: string;
  /** Shows the Arrived and No-show buttons on BOOKED rows. */
  canWrite: boolean;
  /** Disables the buttons while a write is on its way. */
  busy: boolean;
  onArrived: (id: string) => void;
  onNoShow: (id: string) => void;
}

/** Table of one day's appointments; a row (or Enter on it) opens the appointment. */
export function AppointmentTable({
  caption,
  appointments,
  emptyText,
  canWrite,
  busy,
  onArrived,
  onNoShow,
}: AppointmentTableProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const open = (id: string) =>
    navigate(`/dental/appointments/${id}`, { state: fromState(location.pathname, location.search) });
  if (appointments.length === 0) {
    return <p className="text-muted-foreground text-sm">{emptyText}</p>;
  }
  // Re-read per render; the day list refetches often enough that a stale "started" is a minute at most.
  const now = new Date();
  return (
    <Table aria-label={caption}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("dental.appointments.time")}</TableHead>
          <TableHead>{t("dental.appointments.patient")}</TableHead>
          <TableHead>{t("dental.appointments.dentist")}</TableHead>
          <TableHead>{t("dental.appointments.reason")}</TableHead>
          <TableHead>{t("dental.appointments.statusColumn")}</TableHead>
          {canWrite && <TableHead />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {appointments.map((a) => {
          const booked = a.status === "BOOKED";
          return (
            <TableRow
              key={a.id}
              tabIndex={0}
              className="cursor-pointer"
              onClick={() => open(a.id)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && e.key === "Enter") open(a.id);
              }}
            >
              <TableCell className="font-medium">
                {clinicTimeOfDay(a.startsAt)}
                <span className="text-muted-foreground ml-1 text-xs">
                  {t("dental.appointments.minutes", { count: a.durationMinutes })}
                </span>
              </TableCell>
              <TableCell>
                <div>{a.patientName}</div>
                <div className="text-muted-foreground text-xs">{a.patientPhone}</div>
              </TableCell>
              <TableCell>{a.dentist ?? ""}</TableCell>
              <TableCell>{a.reason ?? ""}</TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-1">
                  <AppointmentStatusBadge status={a.status} />
                  {a.previsit === "SUBMITTED" && (
                    <Badge variant="secondary">{t("dental.appointments.formSubmitted")}</Badge>
                  )}
                </div>
              </TableCell>
              {canWrite && (
                <TableCell className="text-right">
                  {booked && (
                    <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" disabled={busy} onClick={() => onArrived(a.id)}>
                        {t("dental.appointments.arrived")}
                      </Button>
                      {hasStarted(a.startsAt, now) && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => onNoShow(a.id)}>
                          {t("dental.appointments.noShow")}
                        </Button>
                      )}
                    </div>
                  )}
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
