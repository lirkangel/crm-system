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
import { ErrorNotice } from "@/plugins/hotel/ErrorNotice";
import { useApplyPrevisit } from "../hooks";
import type { PrevisitView } from "../types";

interface Props {
  form: PrevisitView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The apply was refused (stale form or patient, wrong state): the section reloads and shows why. */
  onRefused: (err: unknown) => void;
}

/** Confirms copying the submitted identity onto the patient record, sending the versions of the form that was read. */
export function ApplyPrevisitDialog({ form, open, onOpenChange, onRefused }: Props) {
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
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) apply.reset();
      }}
    >
      {open && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("dental.appointment.previsit.applyTitle")}</DialogTitle>
            <DialogDescription>{t("dental.appointment.previsit.applyBody")}</DialogDescription>
          </DialogHeader>
          {apply.error && <ErrorNotice error={apply.error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("dental.appointment.previsit.applyKeep")}
            </Button>
            <Button type="button" disabled={apply.isPending} onClick={() => void confirm()}>
              {t("dental.appointment.previsit.applyConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
