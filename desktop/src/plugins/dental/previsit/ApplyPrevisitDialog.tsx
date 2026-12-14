import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useApplyPrevisit } from "../hooks";
import type { PrevisitView } from "../types";

interface Props {
  form: PrevisitView;
  /** The patient record that Apply overwrites: the appointment's patient. */
  patientName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The apply was refused (stale form or patient, wrong state): the section reloads and shows why. */
  onRefused: (err: unknown) => void;
}

/** A name as compared for the mismatch warning: one Unicode form, single spaces; case and accents still count. */
function sameName(name: string): string {
  return name.normalize("NFC").replace(/\s+/g, " ").trim();
}

/**
 * Confirms copying the submitted identity onto the patient record, sending the versions of the form that was read.
 * A refusal closes the dialog and the section shows it, so nothing stale is left here for the next Apply.
 */
export function ApplyPrevisitDialog({ form, patientName, open, onOpenChange, onRefused }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ApplyBody form={form} patientName={patientName} onOpenChange={onOpenChange} onRefused={onRefused} />}
    </Dialog>
  );
}

function ApplyBody({ form, patientName, onOpenChange, onRefused }: Omit<Props, "open">) {
  const { t } = useTranslation();
  const apply = useApplyPrevisit();

  const confirm = async () => {
    try {
      await apply.mutateAsync({
        appointmentId: form.appointmentId,
        formVersion: form.formVersion,
        patientVersion: form.patientVersion,
      });
      onOpenChange(false);
      toast.success(t("dental.appointment.previsit.applied"));
    } catch (err) {
      onRefused(err);
      onOpenChange(false);
    }
  };

  const formName = form.identity?.fullName?.trim();
  const nameDiffers = !!formName && sameName(formName) !== sameName(patientName);

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("dental.appointment.previsit.applyTitle")}</DialogTitle>
        <DialogDescription>{t("dental.appointment.previsit.applyBody")}</DialogDescription>
      </DialogHeader>
      <p className="text-sm font-medium">{t("dental.appointment.previsit.applyTarget", { name: patientName })}</p>
      {nameDiffers && (
        <p role="note" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          {t("dental.appointment.previsit.applyNameDiffers", { formName, name: patientName })}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t("dental.appointment.previsit.applyKeep")}
        </Button>
        <Button type="button" disabled={apply.isPending} onClick={() => void confirm()}>
          {t("dental.appointment.previsit.applyConfirm")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
