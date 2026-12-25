import type { ReactNode } from "react";

import { Label } from "./label";

interface FormFieldProps {
  /** The id of the control inside, which the label points at. */
  id: string;
  label: string;
  /** What is wrong with the value, under the control. The control sets its own `aria-invalid`. */
  error?: string | null;
  /** The control, and any hint that belongs under it. */
  children: ReactNode;
}

/** One labelled form control with its error line. */
export function FormField({ id, label, error, children }: FormFieldProps) {
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}
