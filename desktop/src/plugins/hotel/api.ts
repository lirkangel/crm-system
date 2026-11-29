import type { ApiClient } from "@/api/client";
import type {
  AvailabilityQuery,
  AvailabilityView,
  CheckInRequest,
  CreateReservationRequest,
  CreatedGuestLink,
  FolioChargeRequest,
  FolioPaymentRequest,
  FolioView,
  FrontDeskEntry,
  GuestLinkView,
  GuestRequest,
  GuestView,
  IdScanView,
  PreArrivalGuestView,
  ReservationView,
  RoomRequest,
  RoomTypeRequest,
  RoomTypeView,
  RoomView,
  StayGuestRequest,
  StayGuestView,
  VoidRequest,
} from "./types";

const BASE = "/api/v1/plugins/hotel";

function withQuery(path: string, params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

const reservationPath = (id: string) => `${BASE}/reservations/${id}`;

// Front desk. `date` defaults to the hotel's business date on the server.

export const listArrivals = (api: ApiClient, date?: string) =>
  api.get<FrontDeskEntry[]>(withQuery(`${BASE}/front-desk/arrivals`, { date }));

/** In-house has no date: it is always who is in the hotel now. */
export const listInHouse = (api: ApiClient) =>
  api.get<FrontDeskEntry[]>(`${BASE}/front-desk/in-house`);

export const listDepartures = (api: ApiClient, date?: string) =>
  api.get<FrontDeskEntry[]>(withQuery(`${BASE}/front-desk/departures`, { date }));

// Reservations and availability.

/** Reservations overlapping [from, to); both dates are required by the server. */
export const listReservations = (api: ApiClient, from: string, to: string) =>
  api.get<ReservationView[]>(withQuery(`${BASE}/reservations`, { from, to }));

export const getReservation = (api: ApiClient, id: string) =>
  api.get<ReservationView>(reservationPath(id));

export const createReservation = (api: ApiClient, body: CreateReservationRequest) =>
  api.post<ReservationView>(`${BASE}/reservations`, { body });

export const cancelReservation = (api: ApiClient, id: string) =>
  api.post<ReservationView>(`${reservationPath(id)}/cancel`);

export const getAvailability = (api: ApiClient, query: AvailabilityQuery) =>
  api.get<AvailabilityView>(withQuery(`${BASE}/availability`, { ...query }));

// Guests.

export const searchGuests = (api: ApiClient, q?: string) =>
  api.get<GuestView[]>(withQuery(`${BASE}/guests`, { q }));

export const createGuest = (api: ApiClient, body: GuestRequest) =>
  api.post<GuestView>(`${BASE}/guests`, { body });

// Stay: check-in/out are not If-Match guarded; only identity corrections are.

export const checkIn = (api: ApiClient, id: string, body: CheckInRequest) =>
  api.post<ReservationView>(`${reservationPath(id)}/check-in`, { body });

export const undoCheckIn = (api: ApiClient, id: string) =>
  api.post<ReservationView>(`${reservationPath(id)}/undo-check-in`);

export const checkOut = (api: ApiClient, id: string) =>
  api.post<ReservationView>(`${reservationPath(id)}/check-out`);

export const undoCheckOut = (api: ApiClient, id: string) =>
  api.post<ReservationView>(`${reservationPath(id)}/undo-check-out`);

export const listStayGuests = (api: ApiClient, id: string) =>
  api.get<StayGuestView[]>(`${reservationPath(id)}/stay-guests`);

/** If-Match: the stay guest's `version`. */
export const correctStayGuest = (
  api: ApiClient,
  id: string,
  stayGuestId: string,
  body: StayGuestRequest,
  version: number,
) =>
  api.put<StayGuestView>(`${reservationPath(id)}/stay-guests/${stayGuestId}`, {
    body,
    ifMatch: version,
  });

// Identity scans. The upload part is named `image`.

export function uploadIdScan(api: ApiClient, id: string, file: File): Promise<IdScanView> {
  const form = new FormData();
  form.append("image", file);
  return api.post<IdScanView>(`${reservationPath(id)}/id-scans`, { form });
}

/** Staff paths of the identity photos; AuthorizedImage fetches them with the token. */
export const stayGuestScanPath = (id: string, stayGuestId: string) =>
  `${reservationPath(id)}/stay-guests/${stayGuestId}/id-scan`;

export const preArrivalScanPath = (id: string, preArrivalGuestId: string) =>
  `${reservationPath(id)}/pre-arrival-guests/${preArrivalGuestId}/id-scan`;

/** Photo bytes need the token, so they come back as a blob for an object URL; never cached. */
export const fetchStayGuestScan = (api: ApiClient, id: string, stayGuestId: string) =>
  api.blob(stayGuestScanPath(id, stayGuestId));

export const fetchPreArrivalScan = (api: ApiClient, id: string, preArrivalGuestId: string) =>
  api.blob(preArrivalScanPath(id, preArrivalGuestId));

// Online check-in.

export const getGuestLink = (api: ApiClient, id: string) =>
  api.get<GuestLinkView>(`${reservationPath(id)}/guest-link`);

/** Makes or regenerates the link; the old one stops working. */
export const createGuestLink = (api: ApiClient, id: string) =>
  api.post<CreatedGuestLink>(`${reservationPath(id)}/guest-link`);

/** 204 with no body. */
export const revokeGuestLink = (api: ApiClient, id: string) =>
  api.del<void>(`${reservationPath(id)}/guest-link`);

export const listPreArrivalGuests = (api: ApiClient, id: string) =>
  api.get<PreArrivalGuestView[]>(`${reservationPath(id)}/pre-arrival-guests`);

// Folio: every write answers with the whole folio.

export const getFolio = (api: ApiClient, id: string) =>
  api.get<FolioView>(`${reservationPath(id)}/folio`);

export const addCharge = (api: ApiClient, id: string, body: FolioChargeRequest) =>
  api.post<FolioView>(`${reservationPath(id)}/folio/charges`, { body });

export const voidCharge = (api: ApiClient, id: string, chargeId: string, body: VoidRequest) =>
  api.post<FolioView>(`${reservationPath(id)}/folio/charges/${chargeId}/void`, { body });

export const addPayment = (api: ApiClient, id: string, body: FolioPaymentRequest) =>
  api.post<FolioView>(`${reservationPath(id)}/folio/payments`, { body });

export const voidPayment = (api: ApiClient, id: string, paymentId: string, body: VoidRequest) =>
  api.post<FolioView>(`${reservationPath(id)}/folio/payments/${paymentId}/void`, { body });

// Catalog. Updates are If-Match guarded.

export const listRoomTypes = (api: ApiClient) => api.get<RoomTypeView[]>(`${BASE}/room-types`);

export const createRoomType = (api: ApiClient, body: RoomTypeRequest) =>
  api.post<RoomTypeView>(`${BASE}/room-types`, { body });

export const updateRoomType = (
  api: ApiClient,
  id: string,
  body: RoomTypeRequest,
  version: number,
) => api.put<RoomTypeView>(`${BASE}/room-types/${id}`, { body, ifMatch: version });

export const listRooms = (api: ApiClient) => api.get<RoomView[]>(`${BASE}/rooms`);

export const createRoom = (api: ApiClient, body: RoomRequest) =>
  api.post<RoomView>(`${BASE}/rooms`, { body });

export const updateRoom = (api: ApiClient, id: string, body: RoomRequest, version: number) =>
  api.put<RoomView>(`${BASE}/rooms/${id}`, { body, ifMatch: version });
