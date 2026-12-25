import { useTranslation } from "react-i18next";

import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { GuestRequest } from "../types";

export type GuestFormErrors = Partial<Record<keyof GuestRequest, string>>;

interface GuestFormProps {
  value: GuestRequest;
  onChange: (value: GuestRequest) => void;
  /** Per-field messages, keyed by GuestRequest field. */
  errors?: GuestFormErrors;
  /** Prefix for input ids, so two forms on one page stay distinct. */
  idPrefix?: string;
}

/** Controlled guest fields; reused inline by the new-reservation flow. */
export function GuestForm({ value, onChange, errors = {}, idPrefix = "guest" }: GuestFormProps) {
  const { t } = useTranslation();
  const field = (name: keyof GuestRequest, label: string, type = "text") => (
    <FormField id={`${idPrefix}-${name}`} label={label} error={errors[name]}>
      <Input
        id={`${idPrefix}-${name}`}
        type={type}
        value={value[name] ?? ""}
        aria-invalid={!!errors[name]}
        onChange={(e) => onChange({ ...value, [name]: e.target.value })}
      />
    </FormField>
  );
  return (
    <div className="grid gap-3">
      {field("fullName", t("hotel.guests.fullName"))}
      {field("phone", t("hotel.guests.phone"), "tel")}
      {field("email", t("hotel.guests.email"), "email")}
    </div>
  );
}
