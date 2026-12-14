import type { PatientRequest, PatientView } from "../types";

/** Form state: every field a string so inputs stay controlled; `toPatientRequest` makes the request. */
export interface PatientFormValue {
  fullName: string;
  phone: string;
  dateOfBirth: string;
  idType: string;
  idNumber: string;
  nationality: string;
  address: string;
}

export type PatientFormErrors = Partial<Record<keyof PatientFormValue, string>>;

export const PATIENT_FIELDS = [
  "fullName",
  "phone",
  "dateOfBirth",
  "idType",
  "idNumber",
  "nationality",
  "address",
] as const;

export const EMPTY_PATIENT: PatientFormValue = {
  fullName: "",
  phone: "",
  dateOfBirth: "",
  idType: "",
  idNumber: "",
  nationality: "VN",
  address: "",
};

export function patientFormValue(p: PatientView): PatientFormValue {
  return {
    fullName: p.fullName,
    phone: p.phone,
    dateOfBirth: p.dateOfBirth,
    idType: p.idType ?? "",
    idNumber: p.idNumber ?? "",
    nationality: p.nationality ?? "",
    address: p.address ?? "",
  };
}

const orNull = (s: string) => (s.trim() ? s.trim() : null);

export function toPatientRequest(v: PatientFormValue): PatientRequest {
  return {
    fullName: v.fullName.trim(),
    phone: v.phone.trim(),
    dateOfBirth: v.dateOfBirth,
    idType: orNull(v.idType),
    idNumber: orNull(v.idNumber),
    nationality: orNull(v.nationality)?.toUpperCase() ?? null,
    address: orNull(v.address),
  };
}

/** Messages for the required fields; empty when the form can be sent. */
export function validatePatient(v: PatientFormValue, required: string): PatientFormErrors {
  const errs: PatientFormErrors = {};
  if (!v.fullName.trim()) errs.fullName = required;
  if (!v.phone.trim()) errs.phone = required;
  if (!v.dateOfBirth) errs.dateOfBirth = required;
  return errs;
}
