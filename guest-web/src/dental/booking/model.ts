import { phoneValid, REASON_CODES } from "../model";

export interface DetailsDraft {
  fullName: string;
  phone: string;
  dateOfBirth: string;
  reasonCode: string;
  note: string;
  consent: boolean;
  /** The honeypot: people never see it, so it stays empty. */
  website: string;
}

export const emptyDraft = (): DetailsDraft => ({
  fullName: "",
  phone: "",
  dateOfBirth: "",
  reasonCode: "",
  note: "",
  consent: false,
  website: "",
});

const pad = (n: number) => String(n).padStart(2, "0");
/** Local calendar date as yyyy-mm-dd, `daysAgo` days back (and `yearsAgo` years). */
const dateBefore = (daysAgo: number, yearsAgo = 0): string => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const latestDob = () => dateBefore(1);

/** i18n keys of what is wrong, per field; empty when the draft can be sent. The server checks again. */
export function validateDetails(d: DetailsDraft): Partial<Record<keyof DetailsDraft, string>> {
  const e: Partial<Record<keyof DetailsDraft, string>> = {};
  const name = d.fullName.trim();
  if (name.length < 2 || name.length > 200) e.fullName = "booking.err.name";
  if (!phoneValid(d.phone)) e.phone = "booking.err.phone";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dateOfBirth) || d.dateOfBirth >= dateBefore(0) || d.dateOfBirth < dateBefore(0, 120)) {
    e.dateOfBirth = "booking.err.dob";
  }
  if (!(REASON_CODES as readonly string[]).includes(d.reasonCode)) e.reasonCode = "booking.err.reason";
  if (d.note.length > 500) e.note = "booking.err.note";
  if (!d.consent) e.consent = "booking.err.consent";
  return e;
}

/** The clinic's local time: the server compares against `Asia/Ho_Chi_Minh`, which has no daylight saving. */
export const toStartsAt = (date: string, time: string): string => `${date}T${time}:00+07:00`;

/** "08:30, 01/12/2026" from an ISO string, read as written (no timezone conversion). */
export function formatStartsAt(startsAt: string): { time: string; date: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(startsAt);
  if (!m) return { time: startsAt, date: "" };
  return { time: `${m[4]}:${m[5]}`, date: `${m[3]}/${m[2]}/${m[1]}` };
}

/** 0 = Sunday, from a yyyy-mm-dd date. */
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();
export const dayMonth = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
