import { useEffect, useState } from "react";

/** The clinic's timezone: +07:00 all year (no daylight saving). Clinic data is entered and shown in it, whatever the device zone. */
export const CLINIC_TZ = "Asia/Ho_Chi_Minh";
const CLINIC_OFFSET = "+07:00";

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLINIC_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: CLINIC_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function part(parts: Intl.DateTimeFormatPart[], type: string): string {
  return parts.find((p) => p.type === type)?.value ?? "";
}

/** The calendar date of an instant in clinic time as yyyy-MM-dd. */
function dateOf(instant: Date): string {
  const parts = dateFormat.formatToParts(instant);
  return `${part(parts, "year")}-${part(parts, "month")}-${part(parts, "day")}`;
}

/** The current calendar date in clinic time as yyyy-MM-dd (no business-day cutoff). */
export function clinicToday(now: Date = new Date()): string {
  return dateOf(now);
}

const TICK_MS = 60_000;

/** Clinic today, re-read every minute so a screen left open does not keep yesterday after midnight. */
export function useClinicToday(): string {
  const [today, setToday] = useState(() => clinicToday());
  useEffect(() => {
    const id = setInterval(() => setToday(clinicToday()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  return today;
}

/** The current instant, re-read every minute so a screen left open notices that a start time has passed. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** A clinic date (yyyy-MM-dd) and time (HH:mm) as the ISO instant the server expects. */
export function toClinicDateTime(date: string, time: string): string {
  return `${date}T${time}:00${CLINIC_OFFSET}`;
}

/** The clinic-time date (yyyy-MM-dd) of an ISO instant. */
export function clinicDate(iso: string): string {
  return dateOf(new Date(iso));
}

/** The clinic-time time of day (HH:mm) of an ISO instant. */
export function clinicTimeOfDay(iso: string): string {
  const parts = timeFormat.formatToParts(new Date(iso));
  return `${part(parts, "hour")}:${part(parts, "minute")}`;
}

/** Whether an appointment starting at the ISO instant has started by now. */
export function hasStarted(iso: string, now: Date = new Date()): boolean {
  return new Date(iso).getTime() <= now.getTime();
}
