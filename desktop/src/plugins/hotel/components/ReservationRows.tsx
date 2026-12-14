import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fromState } from "@/lib/navigation/backLink";
import { displayDate } from "../today";
import type { ReservationView } from "../types";
import { StatusBadge } from "./StatusBadge";

export interface ReservationRow {
  reservation: ReservationView;
  /** Extra text under the status badge (late, overdue, pre-arrival). */
  flags?: string[];
}

interface ReservationTableProps {
  caption: string;
  rows: ReservationRow[];
  emptyText: string;
}

/** Shared table of reservations; a row (or Enter on it) opens the reservation. */
export function ReservationTable({ caption, rows, emptyText }: ReservationTableProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const open = (id: string) =>
    navigate(`/hotel/reservations/${id}`, { state: fromState(location.pathname, location.search) });
  if (rows.length === 0) {
    return <p className="text-muted-foreground text-sm">{emptyText}</p>;
  }
  return (
    <Table aria-label={caption}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("hotel.reservations.code")}</TableHead>
          <TableHead>{t("hotel.reservations.guest")}</TableHead>
          <TableHead>{t("hotel.reservations.room")}</TableHead>
          <TableHead>{t("hotel.reservations.dates")}</TableHead>
          <TableHead>{t("hotel.reservations.adults")}</TableHead>
          <TableHead>{t("hotel.reservations.status")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ reservation: r, flags }) => (
          <TableRow
            key={r.id}
            tabIndex={0}
            className="cursor-pointer"
            onClick={() => open(r.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter") open(r.id);
            }}
          >
            <TableCell className="font-medium">{r.code}</TableCell>
            <TableCell>{r.guestName}</TableCell>
            <TableCell>{r.roomNumber}</TableCell>
            <TableCell>{`${displayDate(r.checkIn)} – ${displayDate(r.checkOut)}`}</TableCell>
            <TableCell>{r.adults}</TableCell>
            <TableCell>
              <div className="flex flex-wrap items-center gap-1">
                <StatusBadge status={r.status} />
                {(flags ?? []).map((f) => (
                  <span key={f} className="text-muted-foreground text-xs">
                    {f}
                  </span>
                ))}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
