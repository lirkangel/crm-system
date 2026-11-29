/** Mirrors the records under server/plugins/hotel (com.crm.hotel.*). Dates are ISO strings, money whole VND. */

export type ReservationStatus = "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
export type BookingSource = "WALK_IN" | "PHONE" | "OTA" | "OTHER";
export type OtaChannel = "BOOKING_COM" | "AGODA" | "TRIP_COM" | "EXPEDIA" | "TRAVELOKA" | "OTHER";
export type PaymentMethod = "CASH" | "CARD" | "BANK_TRANSFER" | "OTA";
export type IdDocType = "CCCD" | "PASSPORT" | "OTHER";

export type FrontDeskKind = "arrivals" | "in-house" | "departures";

export interface ReservationView {
  id: string;
  code: string;
  guestId: string;
  guestName: string;
  roomId: string;
  roomNumber: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  status: ReservationStatus;
  nightlyRateGrossVnd: number;
  totalGrossVnd: number;
  notes: string | null;
  createdAt: string;
  cancelledAt: string | null;
  source: BookingSource;
  otaChannel: OtaChannel | null;
  otaReference: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  version: number;
}

export interface FrontDeskEntry {
  reservation: ReservationView;
  late: boolean;
  overdue: boolean;
  /** Adults who submitted their details through the online check-in link. */
  preArrivalAdults: number;
}

export interface GuestRequest {
  fullName: string;
  phone: string;
  email?: string | null;
}

export interface GuestView {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  version: number;
}

export interface CreateReservationRequest {
  /** Existing guest, or `newGuest` for an inline one. */
  guestId?: string | null;
  newGuest?: GuestRequest | null;
  roomId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  notes?: string | null;
  source?: BookingSource | null;
  otaChannel?: OtaChannel | null;
  otaReference?: string | null;
}

export interface AvailableRoom {
  id: string;
  number: string;
  floor: number | null;
}

export interface RoomTypeAvailability {
  roomTypeId: string;
  code: string;
  nameI18n: Record<string, string>;
  nightlyRateGrossVnd: number;
  totalGrossVnd: number;
  rooms: AvailableRoom[];
}

export interface AvailabilityView {
  checkIn: string;
  checkOut: string;
  nights: number;
  roomTypes: RoomTypeAvailability[];
}

export interface AvailabilityQuery {
  checkIn: string;
  checkOut: string;
  adults: number;
}

export interface RoomTypeView {
  id: string;
  code: string;
  nameI18n: Record<string, string>;
  maxGuests: number;
  nightlyRateGrossVnd: number;
  active: boolean;
  version: number;
}

export interface RoomTypeRequest {
  code: string;
  nameI18n: Record<string, string>;
  maxGuests: number;
  nightlyRateGrossVnd: number;
  active: boolean;
}

export interface RoomView {
  id: string;
  number: string;
  roomTypeId: string;
  floor: number | null;
  inService: boolean;
  version: number;
}

export interface RoomRequest {
  number: string;
  roomTypeId: string;
  floor?: number | null;
  inService: boolean;
}

export interface StayGuestView {
  id: string;
  idType: IdDocType;
  idNumber: string;
  fullName: string;
  dateOfBirth: string;
  nationality: string;
  address: string | null;
  visaNumber: string | null;
  entryDate: string | null;
  version: number;
}

export interface StayGuestRequest {
  idType: IdDocType;
  idNumber: string;
  fullName: string;
  dateOfBirth: string;
  /** Two upper-case letters. */
  nationality: string;
  address?: string | null;
  visaNumber?: string | null;
  entryDate?: string | null;
  /** Id scan whose photo is kept with this identity record. */
  idScanId?: string | null;
}

export interface CheckInRequest {
  adults: StayGuestRequest[];
  /** Optional room change at check-in. */
  roomId?: string | null;
}

export interface FolioChargeView {
  id: string;
  reservationId: string;
  description: string;
  amountGrossVnd: number;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
  version: number;
}

export interface FolioPaymentView {
  id: string;
  reservationId: string;
  method: PaymentMethod;
  otaChannel: OtaChannel | null;
  reference: string | null;
  amountGrossVnd: number;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
  version: number;
}

export interface FolioView {
  reservationId: string;
  status: ReservationStatus;
  roomChargeGrossVnd: number;
  charges: FolioChargeView[];
  payments: FolioPaymentView[];
  chargesTotalGrossVnd: number;
  paymentsTotalGrossVnd: number;
  balanceGrossVnd: number;
}

export interface FolioChargeRequest {
  description: string;
  amountGrossVnd: number;
}

export interface FolioPaymentRequest {
  method: PaymentMethod;
  otaChannel?: OtaChannel | null;
  reference?: string | null;
  amountGrossVnd: number;
}

export interface VoidRequest {
  reason: string;
}

/** Fields decoded from a CCCD photo (the server's `ScanFields`). */
export interface ScanFields {
  idType: IdDocType;
  idNumber: string | null;
  fullName: string | null;
  dateOfBirth: string | null;
  nationality: string | null;
  address: string | null;
  sex: string | null;
  issueDate: string | null;
}

export interface IdScanView {
  scanId: string;
  fields: ScanFields;
}

export interface GuestLinkView {
  exists: boolean;
  createdAt: string | null;
  expiresAt: string | null;
}

/** Response of creating a guest link; the URL holds the token and is shown once. */
export interface CreatedGuestLink {
  url: string;
  expiresAt: string;
}

export interface PreArrivalGuestView {
  id: string;
  idType: IdDocType;
  idNumber: string;
  fullName: string;
  dateOfBirth: string;
  nationality: string;
  address: string | null;
  visaNumber: string | null;
  entryDate: string | null;
  idScanId: string | null;
  editedFields: string[];
  consentAt: string;
  submittedAt: string;
}
