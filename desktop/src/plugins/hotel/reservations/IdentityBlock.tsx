import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "@/api/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ErrorNotice } from "../ErrorNotice";
import { useUploadIdScanMutation } from "../hooks";
import { Button } from "@/components/ui/button";
import type { PreArrivalGuestView } from "../types";
import {
  emptyIdentity,
  ID_TYPES,
  identityFrom,
  mergeScan,
  type IdentityErrors,
  type IdentityField,
  type IdentityForm,
} from "./identity";

/** The server's limit on a CCCD scan (IdScanService.MAX_BYTES and spring.servlet.multipart.max-file-size). */
export const MAX_SCAN_BYTES = 10 * 1024 * 1024;

interface FieldsProps {
  /** Prefix of the input ids, unique per form on the page. */
  idPrefix: string;
  form: IdentityForm;
  onChange: (name: IdentityField, value: string) => void;
  errors: IdentityErrors;
}

/** The identity inputs shared by the check-in blocks and the correction form. */
export function IdentityFields({ idPrefix, form, onChange, errors }: FieldsProps) {
  const { t } = useTranslation();
  const text = (name: Exclude<IdentityField, "idType">, label: string, type = "text") => (
    <div className="grid gap-1">
      <Label htmlFor={`${idPrefix}-${name}`}>{label}</Label>
      <Input
        id={`${idPrefix}-${name}`}
        type={type}
        value={form[name]}
        aria-invalid={!!errors[name]}
        onChange={(e) => onChange(name, e.target.value)}
      />
      {errors[name] && <p className="text-destructive text-xs">{errors[name]}</p>}
    </div>
  );
  return (
    <>
      <div className="grid gap-1">
        <Label htmlFor={`${idPrefix}-idType`}>{t("hotel.detail.idType")}</Label>
        <Select
          id={`${idPrefix}-idType`}
          value={form.idType}
          onChange={(e) => onChange("idType", e.target.value)}
        >
          {ID_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`hotel.detail.idTypes.${type}`)}
            </option>
          ))}
        </Select>
      </div>
      {text("idNumber", t("hotel.detail.idNumber"))}
      {text("fullName", t("hotel.detail.fullName"))}
      {text("dateOfBirth", t("hotel.detail.dateOfBirth"), "date")}
      {text("nationality", t("hotel.detail.nationality"))}
      {text("address", t("hotel.detail.address"))}
      {text("visaNumber", t("hotel.detail.visaNumber"))}
      {text("entryDate", t("hotel.detail.entryDate"), "date")}
    </>
  );
}

export interface IdentityBlockValue {
  form: IdentityForm;
  /** The uploaded (or online-submitted) scan this identity record keeps. */
  scanId: string | null;
  /** The online submission this block was filled from, so no other block offers it again. */
  submissionId: string | null;
}

interface BlockProps {
  reservationId: string;
  /** Zero-based position among the adults. */
  index: number;
  value: IdentityBlockValue;
  /** Takes an updater, so an upload that finishes late merges into the current values, not the ones at pick time. */
  onChange: (update: (current: IdentityBlockValue) => IdentityBlockValue) => void;
  errors: IdentityErrors;
  /** Online submissions this block may be filled from (the ones no other block uses). */
  submissions: PreArrivalGuestView[];
  /** Tells the dialog a scan upload is running. */
  onBusy: (busy: boolean) => void;
  /** Removes this guest from the check-in; absent when the block can't be removed (the last one, or uploading). */
  onRemove?: () => void;
}

/** One adult's identity record: a CCCD photo to read the fields from, then the fields themselves. */
export function IdentityBlock({
  reservationId,
  index,
  value,
  onChange,
  errors,
  submissions,
  onBusy,
  onRemove,
}: BlockProps) {
  const { t } = useTranslation();
  const upload = useUploadIdScanMutation();
  const [uploadError, setUploadError] = useState<unknown>(null);
  const prefix = `ci-${index}`;

  const scan = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    if (file.size > MAX_SCAN_BYTES) {
      // Refused before sending: the same message the server's 413 would bring.
      setUploadError(new ApiError(413, "PAYLOAD_TOO_LARGE", "Upload is too large"));
      return;
    }
    onBusy(true);
    try {
      const result = await upload.mutateAsync({ reservationId, file });
      onChange((v) => ({ ...v, form: mergeScan(v.form, result.fields), scanId: result.scanId }));
    } catch (err) {
      setUploadError(err);
    } finally {
      onBusy(false);
    }
  };

  return (
    <fieldset className="grid gap-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{t("hotel.checkIn.guest", { n: index + 1 })}</legend>
      {onRemove && (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={t("hotel.checkIn.removeGuestLabel", { n: index + 1 })}
            onClick={onRemove}
          >
            {t("hotel.checkIn.removeGuest")}
          </Button>
        </div>
      )}
      {submissions.length > 0 && (
        <div className="grid gap-1">
          <Label htmlFor={`${prefix}-submission`}>{t("hotel.checkIn.fromSubmission")}</Label>
          <Select
            id={`${prefix}-submission`}
            value={value.submissionId ?? ""}
            onChange={(e) => {
              const picked = submissions.find((s) => s.id === e.target.value);
              // Clearing the choice clears what it filled in, or the submission would be offered (and used) twice.
              onChange((v) =>
                picked
                  ? { ...v, form: identityFrom(picked), scanId: picked.idScanId, submissionId: picked.id }
                  : { ...v, form: emptyIdentity(), scanId: null, submissionId: null },
              );
            }}
          >
            <option value="" />
            {submissions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
              </option>
            ))}
          </Select>
        </div>
      )}
      <div className="grid gap-1">
        <Label htmlFor={`${prefix}-scan`}>{t("hotel.checkIn.scan")}</Label>
        <Input
          id={`${prefix}-scan`}
          type="file"
          accept="image/*"
          disabled={upload.isPending}
          onChange={(e) => {
            const input = e.target;
            void scan(input.files?.[0]).finally(() => {
              input.value = "";
            });
          }}
        />
        {upload.isPending && (
          <p role="status" className="text-muted-foreground text-xs">
            {t("hotel.checkIn.scanning")}
          </p>
        )}
        {value.scanId && !upload.isPending && (
          <div className="flex items-center gap-2">
            <p className="text-muted-foreground text-xs">{t("hotel.checkIn.scanAttached")}</p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onChange((v) => ({ ...v, scanId: null }))}
            >
              {t("hotel.checkIn.removePhoto")}
            </Button>
          </div>
        )}
      </div>
      {uploadError != null && <ErrorNotice error={uploadError} />}
      <IdentityFields
        idPrefix={prefix}
        form={value.form}
        errors={errors}
        onChange={(name, v) => onChange((cur) => ({ ...cur, form: { ...cur.form, [name]: v } }))}
      />
    </fieldset>
  );
}
