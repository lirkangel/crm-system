import type { ApiClient } from "@/api/client";
import type {
  AppointmentView,
  BookRequest,
  BookingRequestDetail,
  BookingRequestFilter,
  BookingRequestView,
  ConfirmRequest,
  CreatedVisitLink,
  DeclineRequest,
  PatientRequest,
  PatientSearch,
  PatientView,
  PrevisitView,
  RescheduleRequest,
  VisitLinkView,
} from "./types";

const BASE = "/api/v1/plugins/dental";

function withQuery(path: string, params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

const appointmentPath = (id: string) => `${BASE}/appointments/${id}`;

// Appointments.

/** Appointments of one clinic day (yyyy-MM-dd, clinic time). */
export const listDay = (api: ApiClient, date: string) =>
  api.get<AppointmentView[]>(withQuery(`${BASE}/appointments`, { date }));

export const getAppointment = (api: ApiClient, id: string) =>
  api.get<AppointmentView>(appointmentPath(id));

export const bookAppointment = (api: ApiClient, body: BookRequest) =>
  api.post<AppointmentView>(`${BASE}/appointments`, { body });

/** If-Match: the appointment's `version`. */
export const rescheduleAppointment = (
  api: ApiClient,
  id: string,
  body: RescheduleRequest,
  version: number,
) => api.patch<AppointmentView>(appointmentPath(id), { body, ifMatch: version });

export const cancelAppointment = (api: ApiClient, id: string) =>
  api.post<AppointmentView>(`${appointmentPath(id)}/cancel`);

export const markArrived = (api: ApiClient, id: string) =>
  api.post<AppointmentView>(`${appointmentPath(id)}/arrive`);

export const markNoShow = (api: ApiClient, id: string) =>
  api.post<AppointmentView>(`${appointmentPath(id)}/no-show`);

// Visit link (the patient's personal pre-visit link).

export const getVisitLink = (api: ApiClient, id: string) =>
  api.get<VisitLinkView>(`${appointmentPath(id)}/visit-link`);

/** Makes or regenerates the link; the old one stops working. The URL is shown once. */
export const createVisitLink = (api: ApiClient, id: string) =>
  api.post<CreatedVisitLink>(`${appointmentPath(id)}/visit-link`);

/** 204 with no body. */
export const revokeVisitLink = (api: ApiClient, id: string) =>
  api.del<void>(`${appointmentPath(id)}/visit-link`);

// Pre-visit form.

export const getPrevisit = (api: ApiClient, id: string) =>
  api.get<PrevisitView>(`${appointmentPath(id)}/previsit`);

/** Staff path of the ID photo; AuthorizedImage fetches it with the token. */
export const previsitScanPath = (id: string) => `${appointmentPath(id)}/previsit/id-scan`;

/** Copies the form onto the patient. If-Match: the form's `patientVersion`; body: its `formVersion`. */
export const applyPrevisit = (
  api: ApiClient,
  id: string,
  formVersion: number,
  patientVersion: number,
) =>
  api.post<PatientView>(`${appointmentPath(id)}/previsit/apply`, {
    body: { formVersion },
    ifMatch: patientVersion,
  });

// Patients.

export const searchPatients = (api: ApiClient, query: PatientSearch = {}) =>
  api.get<PatientView[]>(withQuery(`${BASE}/patients`, { phone: query.phone, q: query.q }));

export const createPatient = (api: ApiClient, body: PatientRequest) =>
  api.post<PatientView>(`${BASE}/patients`, { body });

/** If-Match: the patient's `version`. */
export const updatePatient = (api: ApiClient, id: string, body: PatientRequest, version: number) =>
  api.put<PatientView>(`${BASE}/patients/${id}`, { body, ifMatch: version });

// Online booking requests.

export const listBookingRequests = (api: ApiClient, filter: BookingRequestFilter = {}) =>
  api.get<BookingRequestView[]>(
    withQuery(`${BASE}/booking-requests`, {
      status: filter.status,
      from: filter.from,
      to: filter.to,
    }),
  );

export const getBookingRequest = (api: ApiClient, id: string) =>
  api.get<BookingRequestDetail>(`${BASE}/booking-requests/${id}`);

/** If-Match: the request's `version`. Answers with the new appointment. */
export const confirmBookingRequest = (
  api: ApiClient,
  id: string,
  body: ConfirmRequest,
  version: number,
) => api.post<AppointmentView>(`${BASE}/booking-requests/${id}/confirm`, { body, ifMatch: version });

/** If-Match: the request's `version`. */
export const declineBookingRequest = (
  api: ApiClient,
  id: string,
  body: DeclineRequest,
  version: number,
) =>
  api.post<BookingRequestView>(`${BASE}/booking-requests/${id}/decline`, {
    body,
    ifMatch: version,
  });
