import type { TFunction } from "i18next";

import { ApiError } from "@/api/client";
import { hotelToday } from "../today";
import type { IdDocType, ScanFields, StayGuestRequest } from "../types";

export const ID_TYPES: IdDocType[] = ["CCCD", "PASSPORT", "OTHER"];

/** The editable fields of an identity record, as named in StayGuestRequest. */
export const IDENTITY_FIELDS = [
  "idType",
  "idNumber",
  "fullName",
  "dateOfBirth",
  "nationality",
  "address",
  "visaNumber",
  "entryDate",
] as const;

export type IdentityField = (typeof IDENTITY_FIELDS)[number];

export interface IdentityForm {
  idType: IdDocType;
  idNumber: string;
  fullName: string;
  dateOfBirth: string;
  nationality: string;
  address: string;
  visaNumber: string;
  entryDate: string;
}

export type IdentityErrors = Partial<Record<IdentityField, string>>;

/** Most guests are Vietnamese citizens with a CCCD. */
export const emptyIdentity = (): IdentityForm => ({
  idType: "CCCD",
  idNumber: "",
  fullName: "",
  dateOfBirth: "",
  nationality: "VN",
  address: "",
  visaNumber: "",
  entryDate: "",
});

/** True while the staff has typed nothing yet (the default idType and nationality don't count). */
export const isEmptyIdentity = (f: IdentityForm): boolean =>
  !f.idNumber.trim() && !f.fullName.trim() && !f.dateOfBirth && !f.address.trim();

interface IdentitySource {
  idType: IdDocType;
  idNumber: string;
  fullName: string;
  dateOfBirth: string;
  nationality: string;
  address: string | null;
  visaNumber: string | null;
  entryDate: string | null;
}

/** From a stay guest or a pre-arrival submission. */
export const identityFrom = (s: IdentitySource): IdentityForm => ({
  idType: s.idType,
  idNumber: s.idNumber,
  fullName: s.fullName,
  dateOfBirth: s.dateOfBirth,
  nationality: s.nationality,
  address: s.address ?? "",
  visaNumber: s.visaNumber ?? "",
  entryDate: s.entryDate ?? "",
});

/**
 * Overlays the values the server decoded from a CCCD; fields it could not read keep what is there. A CCCD is a
 * Vietnamese citizen's document, so the foreigner-only fields (visa, entry date) of whatever was there are dropped.
 */
export function mergeScan(form: IdentityForm, scan: ScanFields): IdentityForm {
  return {
    ...form,
    idType: ID_TYPES.includes(scan.idType) ? scan.idType : form.idType,
    idNumber: scan.idNumber ?? form.idNumber,
    fullName: scan.fullName ?? form.fullName,
    dateOfBirth: scan.dateOfBirth ?? form.dateOfBirth,
    nationality: scan.nationality ?? form.nationality,
    address: scan.address ?? form.address,
    visaNumber: "",
    entryDate: "",
  };
}

/** The checks the server makes on one identity record, so most mistakes never leave the form. */
export function validateIdentity(form: IdentityForm, t: TFunction): IdentityErrors {
  const errs: IdentityErrors = {};
  const nationality = form.nationality.trim().toUpperCase();
  if (!form.idNumber.trim()) errs.idNumber = t("hotel.detail.required");
  if (!form.fullName.trim()) errs.fullName = t("hotel.detail.required");
  if (!form.dateOfBirth) errs.dateOfBirth = t("hotel.detail.required");
  if (!/^[A-Z]{2}$/.test(nationality)) errs.nationality = t("hotel.detail.invalidNationality");
  else if (nationality === "VN" && !form.address.trim()) errs.address = t("hotel.detail.addressRequired");
  if (form.entryDate && form.entryDate > hotelToday()) errs.entryDate = t("hotel.detail.entryDateFuture");
  return errs;
}

export function toStayGuestRequest(form: IdentityForm, idScanId?: string | null): StayGuestRequest {
  return {
    idType: form.idType,
    idNumber: form.idNumber.trim(),
    fullName: form.fullName.trim(),
    dateOfBirth: form.dateOfBirth,
    nationality: form.nationality.trim().toUpperCase(),
    address: form.address.trim() || null,
    visaNumber: form.visaNumber.trim() || null,
    entryDate: form.entryDate || null,
    ...(idScanId !== undefined && { idScanId }),
  };
}

/**
 * Where a server validation path points: `idNumber` (a correction) or `adults[1].idNumber` (check-in; index 0 for a
 * correction). Null when it names no identity field.
 */
export function identityFieldOf(path: string | null | undefined): { index: number; name: IdentityField } | null {
  if (!path) return null;
  const match = /^(?:adults\[(\d+)\]\.)?(\w+)$/.exec(path);
  const name = IDENTITY_FIELDS.find((f) => f === match?.[2]);
  return match && name ? { index: match[1] === undefined ? 0 : Number(match[1]), name } : null;
}

/**
 * Server validation messages of a rejected request, by block (adult) index. Null when the error names no identity
 * field, so the caller shows it as a banner instead.
 */
export function serverIdentityErrors(error: unknown): Record<number, IdentityErrors> | null {
  if (!(error instanceof ApiError)) return null;
  const entries = error.fieldErrors.length > 0
    ? error.fieldErrors
    : error.field
      ? [{ field: error.field, message: error.detail ?? error.message }]
      : [];
  const out: Record<number, IdentityErrors> = {};
  for (const { field, message } of entries) {
    const target = identityFieldOf(field);
    if (target) (out[target.index] ??= {})[target.name] ??= message;
  }
  return Object.keys(out).length > 0 ? out : null;
}
