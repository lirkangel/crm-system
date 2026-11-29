import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ErrorNotice } from "../ErrorNotice";
import { useUploadIdScanMutation } from "../hooks";
import { ID_TYPES, mergeScan, type IdentityErrors, type IdentityField, type IdentityForm } from "./identity";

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
}

interface BlockProps {
  reservationId: string;
  /** Zero-based position among the adults. */
  index: number;
  value: IdentityBlockValue;
  onChange: (value: IdentityBlockValue) => void;
  errors: IdentityErrors;
}

/** One adult's identity record: a CCCD photo to read the fields from, then the fields themselves. */
export function IdentityBlock({ reservationId, index, value, onChange, errors }: BlockProps) {
  const { t } = useTranslation();
  const upload = useUploadIdScanMutation();
  const [uploadError, setUploadError] = useState<unknown>(null);
  const prefix = `ci-${index}`;

  const scan = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const result = await upload.mutateAsync({ reservationId, file });
      onChange({ form: mergeScan(value.form, result.fields), scanId: result.scanId });
    } catch (err) {
      setUploadError(err);
    }
  };

  return (
    <fieldset className="grid gap-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{t("hotel.checkIn.guest", { n: index + 1 })}</legend>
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
          <p className="text-muted-foreground text-xs">{t("hotel.checkIn.scanAttached")}</p>
        )}
      </div>
      {uploadError != null && <ErrorNotice error={uploadError} />}
      <IdentityFields
        idPrefix={prefix}
        form={value.form}
        errors={errors}
        onChange={(name, v) => onChange({ ...value, form: { ...value.form, [name]: v } })}
      />
    </fieldset>
  );
}
