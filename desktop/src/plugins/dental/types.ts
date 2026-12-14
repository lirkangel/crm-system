/** Mirrors the records under server/plugins/dental (com.crm.dental.*). Instants are ISO strings; `startsAt` carries the clinic's +07:00 offset. */

export type AppointmentStatus = "BOOKED" | "ARRIVED" | "CANCELLED" | "NO_SHOW";
export type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED" | "EXPIRED";
export type PrevisitState = "NONE" | "SUBMITTED";
export type ReasonCode = "CHECKUP" | "PAIN" | "CLEANING" | "OTHER";
export type AllergyCode =
  | "PENICILLIN"
  | "OTHER_ANTIBIOTIC"
  | "LOCAL_ANAESTHETIC"
  | "LATEX"
  | "OTHER";
export type IdDocType = "CCCD" | "PASSPORT" | "OTHER";

export interface AppointmentView {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  startsAt: string;
  durationMinutes: number;
  dentist: string | null;
  reason: string | null;
  status: AppointmentStatus;
  previsit: PrevisitState;
  createdAt: string;
  version: number;
}

export interface PatientRequest {
  fullName: string;
  phone: string;
  /** yyyy-MM-dd */
  dateOfBirth: string;
  idType?: string | null;
  idNumber?: string | null;
  /** ISO alpha-2 */
  nationality?: string | null;
  address?: string | null;
}

export interface PatientView {
  id: string;
  fullName: string;
  phone: string;
  dateOfBirth: string;
  idType: string | null;
  idNumber: string | null;
  nationality: string | null;
  address: string | null;
  createdAt: string;
  version: number;
}

/** Exactly one of `patientId` or `newPatient`. `durationMinutes` defaults to 30 on the server. */
export interface BookRequest {
  patientId?: string;
  newPatient?: PatientRequest;
  startsAt: string;
  durationMinutes?: number;
  dentist?: string | null;
  reason?: string | null;
}

/** A missing duration or dentist is left as it is. */
export interface RescheduleRequest {
  startsAt: string;
  durationMinutes?: number;
  dentist?: string | null;
}

export interface PrevisitIdentity {
  idType: IdDocType | string;
  idNumber: string;
  fullName: string;
  dateOfBirth: string;
  nationality: string;
  address: string | null;
}

export interface AllergyAnswer {
  none: boolean;
  items: AllergyCode[] | null;
  otherText: string | null;
}

export interface MedicineAnswer {
  none: boolean;
  text: string | null;
}

export interface ReasonAnswer {
  code: ReasonCode;
  text: string | null;
}

/** A submitted pre-visit form. Health data: never keep it after its screen unmounts. */
export interface PrevisitView {
  appointmentId: string;
  patientId: string;
  /** If-Match of the apply call. */
  patientVersion: number;
  /** Body `formVersion` of the apply call. */
  formVersion: number;
  /** Null for a child's form without identity details. */
  identity: PrevisitIdentity | null;
  parentName: string | null;
  parentPhone: string | null;
  phone: string | null;
  allergies: AllergyAnswer;
  medicines: MedicineAnswer;
  reason: ReasonAnswer;
  hasIdScan: boolean;
  editedFields: string[];
  consentAt: string;
  noticeVersion: string;
  submittedAt: string;
}

export interface VisitLinkView {
  exists: boolean;
  createdAt: string | null;
  expiresAt: string | null;
}

/** Returned once on creation; the URL is never kept. */
export interface CreatedVisitLink {
  url: string;
  expiresAt: string;
}

export interface BookingRequestView {
  id: string;
  reference: string;
  fullName: string;
  phone: string;
  dateOfBirth: string;
  reasonCode: ReasonCode;
  startsAt: string;
  durationMinutes: number;
  status: BookingStatus;
  createdAt: string;
  version: number;
}

export interface BookingRequestMatch {
  patientId: string;
  fullName: string;
  dateOfBirth: string;
}

export interface BookingRequestDetail {
  request: BookingRequestView;
  /** Null unless the caller may read health text and the patient wrote one. */
  note: string | null;
  /** Existing patients with the same phone. */
  matches: BookingRequestMatch[];
  appointmentId: string | null;
  declineReason: string | null;
}

/** Every field optional; `override` confirms into a time with no free chair. */
export interface ConfirmRequest {
  patientId?: string;
  startsAt?: string;
  durationMinutes?: number;
  dentist?: string | null;
  override?: boolean;
}

export interface DeclineRequest {
  reason?: string | null;
}

export interface PatientSearch {
  phone?: string;
  q?: string;
}

export interface BookingRequestFilter {
  status?: BookingStatus;
  from?: string;
  to?: string;
}
