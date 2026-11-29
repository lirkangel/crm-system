import type { AvailabilityQuery, FrontDeskKind } from "./types";

/** Query-key factory; every key starts with "hotel" so one call can reset the plugin. */
export const hotelKeys = {
  all: ["hotel"] as const,

  frontDeskAll: () => [...hotelKeys.all, "front-desk"] as const,
  frontDesk: (kind: FrontDeskKind, date?: string) =>
    [...hotelKeys.frontDeskAll(), kind, date ?? null] as const,

  reservationsAll: () => [...hotelKeys.all, "reservations"] as const,
  reservations: (from: string, to: string) => [...hotelKeys.reservationsAll(), from, to] as const,
  reservation: (id: string) => [...hotelKeys.all, "reservation", id] as const,
  stayGuests: (id: string) => [...hotelKeys.reservation(id), "stay-guests"] as const,
  folio: (id: string) => [...hotelKeys.reservation(id), "folio"] as const,
  guestLink: (id: string) => [...hotelKeys.reservation(id), "guest-link"] as const,
  preArrivalGuests: (id: string) => [...hotelKeys.reservation(id), "pre-arrival-guests"] as const,

  availabilityAll: () => [...hotelKeys.all, "availability"] as const,
  availability: (query: AvailabilityQuery) => [...hotelKeys.availabilityAll(), query] as const,

  guestsAll: () => [...hotelKeys.all, "guests"] as const,
  guests: (q: string) => [...hotelKeys.guestsAll(), q] as const,

  roomTypes: () => [...hotelKeys.all, "room-types"] as const,
  rooms: () => [...hotelKeys.all, "rooms"] as const,
};
