import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { useApi } from "@/api/ApiProvider";
import { hasFullYear } from "@/plugins/hotel/today";
import * as dental from "./api";
import { dentalKeys } from "./keys";
import type {
  BookRequest,
  BookingRequestFilter,
  ConfirmRequest,
  DeclineRequest,
  PatientRequest,
  PatientSearch,
  RescheduleRequest,
} from "./types";

// Queries. The pre-visit form, booking-request list and detail hold health data: `gcTime: 0` drops
// them from the cache as soon as no screen shows them, and `retry: false` keeps a refusal a refusal.
// The ID photo is deliberately not a query: AuthorizedImage fetches previsitScanPath into an object URL.

/** Appointments of one clinic day (yyyy-MM-dd). */
export function useDentalDay(date: string) {
  const api = useApi();
  return useQuery({
    queryKey: dentalKeys.day(date),
    queryFn: () => dental.listDay(api, date),
    enabled: hasFullYear(date),
  });
}

export function useAppointment(id: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: dentalKeys.appointment(id ?? ""),
    queryFn: () => dental.getAppointment(api, id as string),
    enabled: !!id,
  });
}

/** Pass `enabled: false` when the user lacks dental.appointments.write. */
export function useVisitLink(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: dentalKeys.visitLink(id ?? ""),
    queryFn: () => dental.getVisitLink(api, id as string),
    enabled: !!id && enabled,
  });
}

/** Pass `enabled: false` when the user lacks dental.previsit.read. */
export function usePrevisit(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: dentalKeys.previsit(id ?? ""),
    queryFn: () => dental.getPrevisit(api, id as string),
    enabled: !!id && enabled,
    gcTime: 0,
    retry: false,
  });
}

/** Pass `enabled: false` until there is something to search for, or the user lacks dental.patients.read. */
export function usePatientSearch(query: PatientSearch, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: dentalKeys.patients(query),
    queryFn: () => dental.searchPatients(api, query),
    enabled,
  });
}

/** Pass `enabled: false` when the user lacks dental.bookings.read. */
export function useBookingRequests(filter: BookingRequestFilter = {}, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: dentalKeys.bookingRequests(filter),
    queryFn: () => dental.listBookingRequests(api, filter),
    enabled: enabled && (!filter.from || hasFullYear(filter.from)) && (!filter.to || hasFullYear(filter.to)),
    gcTime: 0,
    retry: false,
  });
}

export function useBookingRequest(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: dentalKeys.bookingRequest(id ?? ""),
    queryFn: () => dental.getBookingRequest(api, id as string),
    enabled: !!id && enabled,
    gcTime: 0,
    retry: false,
  });
}

// Mutations. Each invalidates what its write can change.

/**
 * Everything an appointment's change touches: its day lists, the appointment itself and its visit link. Not the
 * pre-visit form: it does not depend on the appointment's time or status, and the server audits every read of it.
 */
function invalidateAppointmentState(qc: QueryClient, id: string): Promise<unknown> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: dentalKeys.dayAll() }),
    qc.invalidateQueries({ queryKey: dentalKeys.appointment(id), exact: true }),
    qc.invalidateQueries({ queryKey: dentalKeys.visitLink(id) }),
  ]);
}

interface AppointmentVars {
  appointmentId: string;
}

/** Books for an existing or a new patient; the variables hold personal data, so they are not kept. */
export function useBookAppointment() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (body: BookRequest) => dental.bookAppointment(api, body),
    onSuccess: (created) => {
      qc.setQueryData(dentalKeys.appointment(created.id), created);
      return Promise.all([
        qc.invalidateQueries({ queryKey: dentalKeys.dayAll() }),
        // Marked stale only: the search on screen belongs to the page being left.
        qc.invalidateQueries({ queryKey: dentalKeys.patientsAll(), refetchType: "none" }),
      ]);
    },
  });
}

/** Sends If-Match with `version` (the appointment's version). */
export function useRescheduleAppointment() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      appointmentId,
      body,
      version,
    }: AppointmentVars & { body: RescheduleRequest; version: number }) =>
      dental.rescheduleAppointment(api, appointmentId, body, version),
    onSuccess: (_data, { appointmentId }) => invalidateAppointmentState(qc, appointmentId),
  });
}

export function useCancelAppointment() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ appointmentId }: AppointmentVars) => dental.cancelAppointment(api, appointmentId),
    onSuccess: (_data, { appointmentId }) => invalidateAppointmentState(qc, appointmentId),
  });
}

export function useMarkArrived() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ appointmentId }: AppointmentVars) => dental.markArrived(api, appointmentId),
    onSuccess: (_data, { appointmentId }) => invalidateAppointmentState(qc, appointmentId),
  });
}

export function useMarkNoShow() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ appointmentId }: AppointmentVars) => dental.markNoShow(api, appointmentId),
    onSuccess: (_data, { appointmentId }) => invalidateAppointmentState(qc, appointmentId),
  });
}

/**
 * Makes or regenerates the link. The URL goes to the caller only (hold it in component state): the
 * result is not written to the cache and the mutation is dropped as soon as it settles (`gcTime: 0`).
 */
export function useCreateVisitLink() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: ({ appointmentId }: AppointmentVars) => dental.createVisitLink(api, appointmentId),
    onSuccess: (_data, { appointmentId }) =>
      qc.invalidateQueries({ queryKey: dentalKeys.visitLink(appointmentId) }),
  });
}

export function useRevokeVisitLink() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ appointmentId }: AppointmentVars) => dental.revokeVisitLink(api, appointmentId),
    onSuccess: (_data, { appointmentId }) =>
      qc.invalidateQueries({ queryKey: dentalKeys.visitLink(appointmentId) }),
  });
}

/** Sends `formVersion` in the body and If-Match with `patientVersion`, both from the form staff reviewed. */
export function useApplyPrevisit() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: ({
      appointmentId,
      formVersion,
      patientVersion,
    }: AppointmentVars & { formVersion: number; patientVersion: number }) =>
      dental.applyPrevisit(api, appointmentId, formVersion, patientVersion),
    onSuccess: (_data, { appointmentId }) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: dentalKeys.previsit(appointmentId) }),
        qc.invalidateQueries({ queryKey: dentalKeys.patientsAll() }),
        invalidateAppointmentState(qc, appointmentId),
      ]),
  });
}

export function useCreatePatient() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (body: PatientRequest) => dental.createPatient(api, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: dentalKeys.patientsAll() }),
  });
}

/** Sends If-Match with `version` (the patient's version). Names on day lists may change. */
export function useUpdatePatient() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: ({
      patientId,
      body,
      version,
    }: {
      patientId: string;
      body: PatientRequest;
      version: number;
    }) => dental.updatePatient(api, patientId, body, version),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: dentalKeys.patientsAll() }),
        qc.invalidateQueries({ queryKey: dentalKeys.dayAll() }),
        qc.invalidateQueries({ queryKey: dentalKeys.appointmentAll() }),
      ]),
  });
}

/** Everything a booking request's change touches. */
function invalidateBookingRequestState(qc: QueryClient, id: string): Promise<unknown> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: dentalKeys.bookingRequestsAll() }),
    qc.invalidateQueries({ queryKey: dentalKeys.bookingRequest(id) }),
  ]);
}

interface BookingRequestVars {
  requestId: string;
  /** If-Match: the request's version. */
  version: number;
}

/** Without `override` the server refuses a full slot (DENTAL_SLOT_FULL); resend with `override: true` to book anyway. */
export function useConfirmBookingRequest() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: ({ requestId, version, body }: BookingRequestVars & { body: ConfirmRequest }) =>
      dental.confirmBookingRequest(api, requestId, body, version),
    onSuccess: (appointment, { requestId }) => {
      // The desk goes on to the appointment, so it opens from this answer. The request being left is only marked
      // stale: the server audits every read of the patient's note.
      qc.setQueryData(dentalKeys.appointment(appointment.id), appointment);
      return Promise.all([
        qc.invalidateQueries({ queryKey: dentalKeys.bookingRequestsAll() }),
        qc.invalidateQueries({ queryKey: dentalKeys.bookingRequest(requestId), refetchType: "none" }),
        qc.invalidateQueries({ queryKey: dentalKeys.dayAll() }),
        qc.invalidateQueries({ queryKey: dentalKeys.patientsAll() }),
      ]);
    },
  });
}

export function useDeclineBookingRequest() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: ({ requestId, version, body }: BookingRequestVars & { body: DeclineRequest }) =>
      dental.declineBookingRequest(api, requestId, body, version),
    onSuccess: (_data, { requestId }) => invalidateBookingRequestState(qc, requestId),
  });
}
