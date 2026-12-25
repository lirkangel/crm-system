import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { useApi } from "@/api/ApiProvider";
import { ApiError } from "@/api/client";
import * as hotel from "./api";
import { hotelKeys } from "./keys";
import { hasFullYear } from "./today";
import type {
  AvailabilityQuery,
  CheckInRequest,
  CreateReservationRequest,
  FolioChargeRequest,
  FolioPaymentRequest,
  FolioView,
  FrontDeskKind,
  GuestRequest,
  RoomRequest,
  RoomTypeRequest,
  StayGuestRequest,
  VoidRequest,
} from "./types";

// Queries. Identity photos are deliberately NOT queries: fetch them with
// fetchStayGuestScan / fetchPreArrivalScan into an object URL so they never sit in the cache.

/** Arrivals, in-house or departures. `date` is ignored for in-house (always "now"). */
export function useFrontDesk(kind: FrontDeskKind, date?: string) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.frontDesk(kind, kind === "in-house" ? undefined : date),
    queryFn: () => {
      switch (kind) {
        case "arrivals":
          return hotel.listArrivals(api, date);
        case "departures":
          return hotel.listDepartures(api, date);
        case "in-house":
          return hotel.listInHouse(api);
      }
    },
    enabled: kind === "in-house" || date === undefined || hasFullYear(date),
  });
}

export function useReservations(from: string, to: string, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.reservations(from, to),
    queryFn: () => hotel.listReservations(api, from, to),
    enabled: enabled && hasFullYear(from) && hasFullYear(to),
  });
}

export function useReservation(id: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.reservation(id ?? ""),
    queryFn: () => hotel.getReservation(api, id as string),
    enabled: !!id,
  });
}

/** Pass `enabled: false` when the user lacks hotel.stays.read. */
export function useStayGuests(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.stayGuests(id ?? ""),
    queryFn: () => hotel.listStayGuests(api, id as string),
    enabled: !!id && enabled,
    // Identity data: dropped from the cache as soon as no screen shows it.
    gcTime: 0,
  });
}

/** Pass `enabled: false` when the user lacks hotel.folio.read. */
export function useFolio(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.folio(id ?? ""),
    queryFn: () => hotel.getFolio(api, id as string),
    enabled: !!id && enabled,
  });
}

export function useGuestLink(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.guestLink(id ?? ""),
    queryFn: () => hotel.getGuestLink(api, id as string),
    enabled: !!id && enabled,
  });
}

/** Pass `enabled: false` when the user lacks hotel.stays.read. */
export function usePreArrivalGuests(id: string | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.preArrivalGuests(id ?? ""),
    queryFn: () => hotel.listPreArrivalGuests(api, id as string),
    enabled: !!id && enabled,
    // Identity data: dropped from the cache as soon as no screen shows it.
    gcTime: 0,
  });
}

/** Pass `null` until the dates and adults are chosen. */
export function useAvailability(query: AvailabilityQuery | null) {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.availability(query ?? { checkIn: "", checkOut: "", adults: 0 }),
    queryFn: () => hotel.getAvailability(api, query as AvailabilityQuery),
    enabled: query !== null,
  });
}

export function useGuests(q = "") {
  const api = useApi();
  return useQuery({
    queryKey: hotelKeys.guests(q),
    queryFn: () => hotel.searchGuests(api, q),
  });
}

/** Pass `enabled: false` when the user lacks hotel.rooms.read. */
export function useRoomTypes(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: hotelKeys.roomTypes(), queryFn: () => hotel.listRoomTypes(api), enabled });
}

export function useRooms(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: hotelKeys.rooms(), queryFn: () => hotel.listRooms(api), enabled });
}

// Mutations. Each invalidates what its write can change.

/** Everything a reservation's status change touches. */
function invalidateReservationState(qc: QueryClient, id: string): Promise<unknown> {
  return Promise.all([
    // Also its stay guests, folio, guest link and online submissions, whose keys start with this one. Naming them
    // again would cancel and resend the reads this line has just started.
    qc.invalidateQueries({ queryKey: hotelKeys.reservation(id) }),
    qc.invalidateQueries({ queryKey: hotelKeys.frontDeskAll() }),
    qc.invalidateQueries({ queryKey: hotelKeys.reservationsAll() }),
    qc.invalidateQueries({ queryKey: hotelKeys.availabilityAll() }),
  ]);
}

/** Refusals meaning the reservation's status moved on elsewhere (another desk, another window). */
const STALE_STATUS_CODES = ["HOTEL_INVALID_STATE", "HOTEL_ALREADY_CANCELLED"];

/**
 * Returns a handler for a refused status change (check-in, cancel, undo, check-out): when the refusal says the
 * status moved on, the reservation and everything hanging off it is reloaded so the page shows the real state.
 */
export function useReloadOnStaleStatus() {
  const qc = useQueryClient();
  return (reservationId: string, err: unknown) => {
    if (err instanceof ApiError && err.code !== null && STALE_STATUS_CODES.includes(err.code)) {
      void invalidateReservationState(qc, reservationId);
    }
  };
}

interface ReservationVars {
  reservationId: string;
}

export function useCreateReservationMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReservationRequest) => hotel.createReservation(api, body),
    onSuccess: (created) => {
      qc.setQueryData(hotelKeys.reservation(created.id), created);
      // Not awaited: the page moves on to the new reservation, and the room search behind it reloads meanwhile.
      void qc.invalidateQueries({ queryKey: hotelKeys.frontDeskAll() });
      void qc.invalidateQueries({ queryKey: hotelKeys.reservationsAll() });
      void qc.invalidateQueries({ queryKey: hotelKeys.availabilityAll() });
      void qc.invalidateQueries({ queryKey: hotelKeys.guestsAll() });
    },
  });
}

export function useCancelReservationMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: ReservationVars) => hotel.cancelReservation(api, reservationId),
    onSuccess: (_data, { reservationId }) => invalidateReservationState(qc, reservationId),
  });
}

export function useCheckInMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    // The variables hold identity data: do not let them sit in the MutationCache.
    gcTime: 0,
    mutationFn: ({ reservationId, body }: ReservationVars & { body: CheckInRequest }) =>
      hotel.checkIn(api, reservationId, body),
    onSuccess: (_data, { reservationId }) => invalidateReservationState(qc, reservationId),
  });
}

export function useUndoCheckInMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: ReservationVars) => hotel.undoCheckIn(api, reservationId),
    onSuccess: (_data, { reservationId }) => invalidateReservationState(qc, reservationId),
  });
}

export function useCheckOutMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: ReservationVars) => hotel.checkOut(api, reservationId),
    onSuccess: (_data, { reservationId }) => invalidateReservationState(qc, reservationId),
  });
}

export function useUndoCheckOutMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: ReservationVars) => hotel.undoCheckOut(api, reservationId),
    onSuccess: (_data, { reservationId }) => invalidateReservationState(qc, reservationId),
  });
}

/** Sends If-Match with `version` (the stay guest's version). */
export function useCorrectStayGuestMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    // The variables hold identity data: do not let them sit in the MutationCache.
    gcTime: 0,
    mutationFn: ({
      reservationId,
      stayGuestId,
      body,
      version,
    }: ReservationVars & { stayGuestId: string; body: StayGuestRequest; version: number }) =>
      hotel.correctStayGuest(api, reservationId, stayGuestId, body, version),
    onSuccess: (_data, { reservationId }) =>
      qc.invalidateQueries({ queryKey: hotelKeys.stayGuests(reservationId) }),
  });
}

/** Result carries the decoded fields and `scanId` for the check-in form; nothing to invalidate. */
export function useUploadIdScanMutation() {
  const api = useApi();
  return useMutation({
    // The variables hold the photo and the result the decoded identity: keep them out of the MutationCache.
    gcTime: 0,
    mutationFn: ({ reservationId, file }: ReservationVars & { file: File }) =>
      hotel.uploadIdScan(api, reservationId, file),
  });
}

export function useCreateGuestLinkMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    // The result holds the token URL: do not let it sit in the MutationCache.
    gcTime: 0,
    mutationFn: ({ reservationId }: ReservationVars) => hotel.createGuestLink(api, reservationId),
    onSuccess: (_data, { reservationId }) =>
      qc.invalidateQueries({ queryKey: hotelKeys.guestLink(reservationId) }),
  });
}

export function useRevokeGuestLinkMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: ReservationVars) => hotel.revokeGuestLink(api, reservationId),
    onSuccess: (_data, { reservationId }) =>
      qc.invalidateQueries({ queryKey: hotelKeys.guestLink(reservationId) }),
  });
}

/**
 * Every folio write answers with the whole folio after the change, so it is shown as it is instead of being read
 * again (the reservation itself does not change). A read already on its way is dropped: it may predate the write.
 */
async function showFolio(qc: QueryClient, id: string, folio: FolioView): Promise<void> {
  await qc.cancelQueries({ queryKey: hotelKeys.folio(id) });
  qc.setQueryData(hotelKeys.folio(id), folio);
}

export function useAddChargeMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId, body }: ReservationVars & { body: FolioChargeRequest }) =>
      hotel.addCharge(api, reservationId, body),
    onSuccess: (folio, { reservationId }) => showFolio(qc, reservationId, folio),
  });
}

export function useVoidChargeMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      reservationId,
      chargeId,
      body,
    }: ReservationVars & { chargeId: string; body: VoidRequest }) =>
      hotel.voidCharge(api, reservationId, chargeId, body),
    onSuccess: (folio, { reservationId }) => showFolio(qc, reservationId, folio),
  });
}

export function useAddPaymentMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId, body }: ReservationVars & { body: FolioPaymentRequest }) =>
      hotel.addPayment(api, reservationId, body),
    onSuccess: (folio, { reservationId }) => showFolio(qc, reservationId, folio),
  });
}

export function useVoidPaymentMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      reservationId,
      paymentId,
      body,
    }: ReservationVars & { paymentId: string; body: VoidRequest }) =>
      hotel.voidPayment(api, reservationId, paymentId, body),
    onSuccess: (folio, { reservationId }) => showFolio(qc, reservationId, folio),
  });
}

export function useCreateGuestMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GuestRequest) => hotel.createGuest(api, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: hotelKeys.guestsAll() }),
  });
}

function invalidateCatalog(qc: QueryClient): Promise<unknown> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: hotelKeys.roomTypes() }),
    qc.invalidateQueries({ queryKey: hotelKeys.rooms() }),
    qc.invalidateQueries({ queryKey: hotelKeys.availabilityAll() }),
  ]);
}

export function useCreateRoomTypeMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RoomTypeRequest) => hotel.createRoomType(api, body),
    onSuccess: () => invalidateCatalog(qc),
  });
}

/** Sends If-Match with `version` (the room type's version). */
export function useUpdateRoomTypeMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body, version }: { id: string; body: RoomTypeRequest; version: number }) =>
      hotel.updateRoomType(api, id, body, version),
    onSuccess: () => invalidateCatalog(qc),
  });
}

export function useCreateRoomMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RoomRequest) => hotel.createRoom(api, body),
    onSuccess: () => invalidateCatalog(qc),
  });
}

/** Sends If-Match with `version` (the room's version). */
export function useUpdateRoomMutation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body, version }: { id: string; body: RoomRequest; version: number }) =>
      hotel.updateRoom(api, id, body, version),
    onSuccess: () => invalidateCatalog(qc),
  });
}
