import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    <div className="grid gap-1">
      <Label htmlFor={`${idPrefix}-${name}`}>{label}</Label>
      <Input
        id={`${idPrefix}-${name}`}
        type={type}
        value={value[name] ?? ""}
        aria-invalid={!!errors[name]}
        onChange={(e) => onChange({ ...value, [name]: e.target.value })}
      />
      {errors[name] && <p className="text-destructive text-xs">{errors[name]}</p>}
    </div>
  );
  return (
    <div className="grid gap-3">
      {field("fullName", t("hotel.guests.fullName"))}
      {field("phone", t("hotel.guests.phone"), "tel")}
      {field("email", t("hotel.guests.email"), "email")}
    </div>
  );
}
