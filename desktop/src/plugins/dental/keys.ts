import type { BookingRequestFilter, PatientSearch } from "./types";

/** Query-key factory; every key starts with "dental" so one call can reset the plugin. */
export const dentalKeys = {
  all: ["dental"] as const,

  dayAll: () => [...dentalKeys.all, "day"] as const,
  day: (date: string) => [...dentalKeys.dayAll(), date] as const,

  appointmentAll: () => [...dentalKeys.all, "appointment"] as const,
  appointment: (id: string) => [...dentalKeys.appointmentAll(), id] as const,
  visitLink: (id: string) => [...dentalKeys.appointment(id), "visit-link"] as const,
  previsit: (id: string) => [...dentalKeys.appointment(id), "previsit"] as const,

  patientsAll: () => [...dentalKeys.all, "patients"] as const,
  patients: (query: PatientSearch) => [...dentalKeys.patientsAll(), query] as const,

  bookingRequestsAll: () => [...dentalKeys.all, "booking-requests"] as const,
  bookingRequests: (filter: BookingRequestFilter) =>
    [...dentalKeys.bookingRequestsAll(), filter] as const,
  bookingRequest: (id: string) => [...dentalKeys.all, "booking-request", id] as const,
};
