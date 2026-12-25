import { useEffect, useState } from "react";

const HOTEL_TZ = "Asia/Ho_Chi_Minh";
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: HOTEL_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * The server's business-day cutoff (HOTEL_BUSINESS_DAY_CUTOFF, default 06:00): until then the desk is still on the
 * previous date, so a guest arriving at 01:00 checks in for the night they booked. A server with a different cutoff
 * still decides; this only picks the defaults the desk starts from.
 */
const BUSINESS_DAY_CUTOFF_MS = 6 * 60 * 60 * 1000;

/** The current calendar date in the hotel's timezone as yyyy-MM-dd, whatever the device timezone is. */
export function hotelToday(now: Date = new Date()): string {
  const parts = dateFormat.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * The business date of an instant: the hotel-timezone date of (instant − 06:00), as the server's BusinessDay computes
 * it (Ho Chi Minh City has no daylight saving, so shifting the instant is exact).
 */
export function hotelBusinessDate(instant: Date): string {
  return hotelToday(new Date(instant.getTime() - BUSINESS_DAY_CUTOFF_MS));
}

/**
 * The front desk's "today" (the business date). Every desk default uses it: the front-desk lists, new bookings, the
 * reservation list. Dates about the real world (an identity record's entry date) use the calendar {@link hotelToday}.
 */
export function hotelBusinessToday(now: Date = new Date()): string {
  return hotelBusinessDate(now);
}

const TICK_MS = 60_000;

/** The business date, re-read every minute so a screen left open does not keep yesterday after the cutoff. */
export function useHotelBusinessToday(): string {
  const [today, setToday] = useState(() => hotelBusinessToday());
  useEffect(() => {
    const id = setInterval(() => setToday(hotelBusinessToday()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  return today;
}

/** Adds whole days to a yyyy-MM-dd string (calendar arithmetic, no timezone involved). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * False while a year is still being typed: a date box reports 0002-12-05, 0020-12-05 and 0202-12-05 on the way to
 * 2026-12-05, and each of them is a valid date. Reads by date wait for a real year.
 */
export function hasFullYear(date: string): boolean {
  return /^(19|20|21)\d{2}-/.test(date);
}

/** yyyy-MM-dd to dd/MM/yyyy for display. */
export function displayDate(date: string): string {
  const [y, m, d] = date.split("-");
  return y && m && d ? `${d}/${m}/${y}` : date;
}
