import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";

import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { addDays, displayDate } from "@/plugins/hotel/today";
import { useClinicToday } from "../clinicTime";
import { useBookingRequests, useDentalDay, useMarkArrived, useMarkNoShow } from "../hooks";
import { AppointmentTable } from "./AppointmentRows";

export function DayPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentUser } = useCurrentUser();
  const canWrite = hasPermission(currentUser, "dental.appointments.write");
  const canReadBookings = hasPermission(currentUser, "dental.bookings.read");
  // Clinic today, re-read every minute: until the staff picks a date, the list follows it.
  const today = useClinicToday();
  const [picked, setPicked] = useState("");
  const date = picked || today;
  const setDate = (d: string) => setPicked(d === today ? "" : d);

  const day = useDentalDay(date);
  const pending = useBookingRequests({ status: "PENDING" }, canReadBookings);
  const arrived = useMarkArrived();
  const noShow = useMarkNoShow();
  const [actionError, setActionError] = useState<unknown>(null);

  const act = async (run: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await run();
    } catch (err) {
      setActionError(err);
    }
  };

  const appointments = [...(day.data ?? [])].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const pendingCount = canReadBookings ? (pending.data?.length ?? 0) : 0;

  return (
    <div className="grid gap-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{t("dental.appointments.title")}</h1>
        {canWrite && (
          <Button onClick={() => navigate("/dental/appointments/new")}>
            {t("dental.appointments.new")}
          </Button>
        )}
      </div>
      {pendingCount > 0 && (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          {t("dental.appointments.pendingRequests", { count: pendingCount })}{" "}
          <Link to="/dental/requests" className="font-medium underline">
            {t("dental.appointments.openRequests")}
          </Link>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setDate(addDays(date, -1))}>
          {t("dental.appointments.prevDay")}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          {t("dental.appointments.date")}
          <Input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="w-44"
          />
        </label>
        <Button type="button" variant="outline" size="sm" onClick={() => setDate(addDays(date, 1))}>
          {t("dental.appointments.nextDay")}
        </Button>
      </div>
      {actionError != null && <ErrorNotice error={actionError} />}
      {failedWithoutData(day) ? (
        <ErrorNotice error={day.error} onReload={() => void day.refetch()} />
      ) : day.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (
        <div className="grid gap-2">
          <StaleDataNotice query={day} />
          <AppointmentTable
            caption={t("dental.appointments.dayCaption", { date: displayDate(date) })}
            appointments={appointments}
            emptyText={t("dental.appointments.empty")}
            canWrite={canWrite}
            busy={arrived.isPending || noShow.isPending}
            onArrived={(id) => void act(() => arrived.mutateAsync({ appointmentId: id }))}
            onNoShow={(id) => void act(() => noShow.mutateAsync({ appointmentId: id }))}
          />
        </div>
      )}
    </div>
  );
}
