import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { addDays, displayDate } from "@/plugins/hotel/today";
import { ApiError } from "@/api/client";
import { isVersionConflict } from "@/api/errors";
import { useClinicToday, useNow } from "../clinicTime";
import { dentalKeys } from "../keys";
import { useBookingRequests, useDentalDay, useMarkArrived, useMarkNoShow } from "../hooks";
import { AppointmentTable } from "./AppointmentRows";

const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function DayPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentUser } = useCurrentUser();
  const canWrite = hasPermission(currentUser, "dental.appointments.write");
  const canReadBookings = hasPermission(currentUser, "dental.bookings.read");
  // Clinic today, re-read every minute: until the staff picks a date, the list follows it.
  const today = useClinicToday();
  const [actionError, setActionError] = useState<unknown>(null);
  // The picked date lives in the URL, so Back from an appointment returns to the same day.
  const [params, setParams] = useSearchParams();
  const rawDate = params.get("date");
  const picked = rawDate && isValidDate(rawDate) ? rawDate : "";
  const date = picked || today;
  const setDate = (d: string) => {
    // An action error belongs to the day it was made on.
    setActionError(null);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (d === today) next.delete("date");
        else next.set("date", d);
        return next;
      },
      { replace: true },
    );
  };
  const now = useNow();
  const qc = useQueryClient();

  const day = useDentalDay(date);
  const pending = useBookingRequests({ status: "PENDING" }, canReadBookings);
  const arrived = useMarkArrived();
  const noShow = useMarkNoShow();

  const act = async (run: () => Promise<unknown>, done: string) => {
    setActionError(null);
    try {
      await run();
      toast.success(done);
    } catch (err) {
      setActionError(err);
      // The row moved on (another desk changed it): load the real state of the day.
      if ((err instanceof ApiError && err.code === "DENTAL_INVALID_STATE") || isVersionConflict(err)) {
        void qc.invalidateQueries({ queryKey: dentalKeys.dayAll() });
      }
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
      {actionError != null && <ErrorNotice error={actionError} onReload={() => void day.refetch()} />}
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
            now={now}
            onArrived={(id) => void act(() => arrived.mutateAsync({ appointmentId: id }), t("dental.appointments.arrivedDone"))}
            onNoShow={(id) => void act(() => noShow.mutateAsync({ appointmentId: id }), t("dental.appointments.noShowDone"))}
          />
        </div>
      )}
    </div>
  );
}
