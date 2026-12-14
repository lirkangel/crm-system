import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { PatientFormErrors, PatientFormValue } from "./patientFormModel";

interface PatientFormProps {
  value: PatientFormValue;
  onChange: (value: PatientFormValue) => void;
  /** Per-field messages. */
  errors?: PatientFormErrors;
  /** Prefix for input ids, so two forms on one page stay distinct. */
  idPrefix?: string;
}

const ID_TYPES = ["CCCD", "PASSPORT", "OTHER"] as const;

/** Controlled patient fields; reused inline by the new-appointment flow. */
export function PatientForm({ value, onChange, errors = {}, idPrefix = "patient" }: PatientFormProps) {
  const { t } = useTranslation();
  const set = (name: keyof PatientFormValue, v: string) => onChange({ ...value, [name]: v });
  const wrap = (name: keyof PatientFormValue, label: string, control: React.ReactNode) => (
    <div className="grid gap-1">
      <Label htmlFor={`${idPrefix}-${name}`}>{label}</Label>
      {control}
      {errors[name] && <p className="text-destructive text-xs">{errors[name]}</p>}
    </div>
  );
  const input = (name: keyof PatientFormValue, label: string, type = "text", extra: object = {}) =>
    wrap(
      name,
      label,
      <Input
        id={`${idPrefix}-${name}`}
        type={type}
        value={value[name]}
        aria-invalid={!!errors[name]}
        onChange={(e) => set(name, e.target.value)}
        {...extra}
      />,
    );
  return (
    <div className="grid gap-3">
      {input("fullName", t("dental.patients.fullName"))}
      {input("phone", t("dental.patients.phone"), "tel")}
      {input("dateOfBirth", t("dental.patients.dateOfBirth"), "date")}
      {wrap(
        "idType",
        t("dental.patients.idType"),
        <Select
          id={`${idPrefix}-idType`}
          value={value.idType}
          aria-invalid={!!errors.idType}
          onChange={(e) => set("idType", e.target.value)}
        >
          <option value="">{t("dental.patients.idTypeNone")}</option>
          {/* A value the server holds that this list does not know still shows, as itself, instead of "None". */}
          {value.idType !== "" && !(ID_TYPES as readonly string[]).includes(value.idType) && (
            <option value={value.idType}>{value.idType}</option>
          )}
          {ID_TYPES.map((id) => (
            <option key={id} value={id}>
              {t(`dental.patients.idTypes.${id}`)}
            </option>
          ))}
        </Select>,
      )}
      {input("idNumber", t("dental.patients.idNumber"))}
      {input("nationality", t("dental.patients.nationality"), "text", { maxLength: 2 })}
      {input("address", t("dental.patients.address"))}
    </div>
  );
}
