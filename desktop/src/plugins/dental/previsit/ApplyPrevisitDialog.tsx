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
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The apply was refused (stale form or patient, wrong state): the section reloads and shows why. */
  onRefused: (err: unknown) => void;
}

/**
 * Confirms copying the submitted identity onto the patient record, sending the versions of the form that was read.
 * A refusal closes the dialog and the section shows it, so nothing stale is left here for the next Apply.
 */
export function ApplyPrevisitDialog({ form, open, onOpenChange, onRefused }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ApplyBody form={form} onOpenChange={onOpenChange} onRefused={onRefused} />}
    </Dialog>
  );
}

function ApplyBody({ form, onOpenChange, onRefused }: Omit<Props, "open">) {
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

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("dental.appointment.previsit.applyTitle")}</DialogTitle>
        <DialogDescription>{t("dental.appointment.previsit.applyBody")}</DialogDescription>
      </DialogHeader>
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
