const BASE = "/api/v1/plugins/dental/public/booking";

export interface SlotDay {
  date: string;
  slots: string[];
}
export interface SlotsView {
  slotMinutes: number;
  noticeVersion: string;
  clinicName: string;
  /** The number to call when online booking cannot help; null when the clinic has not set one. */
  clinicPhone?: string | null;
  days: SlotDay[];
}
export interface BookingBody {
  fullName: string;
  phone: string;
  dateOfBirth: string;
  reasonCode: "CHECKUP" | "PAIN" | "CLEANING" | "OTHER";
  note?: string;
  startsAt: string;
  consent: true;
  noticeVersion: string;
  website: string;
}
export interface BookingReceipt {
  reference: string;
  startsAt: string;
}

export type BookingFailureKind = "slotTaken" | "limit" | "full" | "noticeChanged" | "invalid" | "network";

export class BookingFailure extends Error {
  readonly kind: BookingFailureKind;
  readonly status: number;
  constructor(kind: BookingFailureKind, status: number, code?: string) {
    super(code ?? `HTTP ${status}`);
    this.kind = kind;
    this.status = status;
  }
}

/** Maps a server problem to what the page does about it. */
export function kindOf(status: number, code?: string): BookingFailureKind {
  switch (code) {
    case "DENTAL_SLOT_TAKEN":
      return "slotTaken";
    case "DENTAL_BOOKING_LIMIT":
      return "limit";
    case "DENTAL_BOOKING_FULL":
      return "full";
    case "DENTAL_NOTICE_CHANGED":
      return "noticeChanged";
    case "RATE_LIMITED":
      return "network";
    case "DENTAL_INVALID_FORM":
    case "BAD_REQUEST":
      return "invalid";
  }
  // A bare 429 is Foundation's transient rate limit: retryable, unlike the dental cap (DENTAL_BOOKING_LIMIT).
  if (status === 400) return "invalid";
  return "network";
}

async function call<T>(path: string, init: RequestInit = {}): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (init.body) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(BASE + path, { ...init, headers, cache: "no-store", credentials: "omit" });
  } catch {
    throw new BookingFailure("network", 0);
  }
  if (!res.ok) {
    let code: string | undefined;
    try {
      const body = await res.json();
      code = typeof body.code === "string" ? body.code : undefined;
    } catch {
      /* not JSON */
    }
    throw new BookingFailure(kindOf(res.status, code), res.status, code);
  }
  let data: T = undefined as T;
  try {
    data = (await res.json()).data as T;
  } catch {
    /* empty body */
  }
  return { status: res.status, data };
}

/** The free times, or "unavailable" when online booking is switched off (404). */
export async function getSlots(): Promise<SlotsView | "unavailable"> {
  try {
    return (await call<SlotsView>("/slots")).data;
  } catch (err) {
    if (err instanceof BookingFailure && err.status === 404) return "unavailable";
    throw err;
  }
}

export async function createRequest(body: BookingBody): Promise<BookingReceipt> {
  return (await call<BookingReceipt>("/requests", { method: "POST", body: JSON.stringify(body) })).data;
}
