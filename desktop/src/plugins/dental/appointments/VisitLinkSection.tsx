import { useEffect, useState } from "react";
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
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { displayDate } from "@/plugins/hotel/today";
import { clinicDate, clinicTimeOfDay } from "../clinicTime";
import { useCreateVisitLink, useRevokeVisitLink, useVisitLink } from "../hooks";

interface Props {
  appointmentId: string;
  /** Create and revoke; without it only the state of the link shows. */
  canWrite: boolean;
}

const clinicStamp = (iso: string) => `${displayDate(clinicDate(iso))} ${clinicTimeOfDay(iso)}`;

/** The patient's pre-visit link: its state, and (with write) create, copy and revoke. Mount only for a BOOKED appointment. */
export function VisitLinkSection({ appointmentId, canWrite }: Props) {
  const { t } = useTranslation();
  const link = useVisitLink(appointmentId);
  const create = useCreateVisitLink();
  const revoke = useRevokeVisitLink();
  const [revokeOpen, setRevokeOpen] = useState(false);
  // The URL embeds the token: it lives only in this state. The mutation's own `data` is reset as soon as it is
  // copied here, and everything goes when the user hides it, the link is revoked or the section unmounts.
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const resetCreate = create.reset;
  useEffect(() => resetCreate, [resetCreate]);

  const doCreate = async () => {
    try {
      const created = await create.mutateAsync({ appointmentId });
      setCreatedUrl(created.url);
      create.reset();
      toast.success(t("dental.appointment.link.created"));
    } catch {
      // shown through create.error below
    }
  };
  const doRevoke = async () => {
    try {
      await revoke.mutateAsync({ appointmentId });
      setCreatedUrl(null);
      setRevokeOpen(false);
      toast.success(t("dental.appointment.link.revoked"));
    } catch {
      // shown in the dialog through revoke.error
    }
  };
  const copy = async () => {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      toast.success(t("dental.appointment.link.copied"));
    } catch {
      toast.error(t("dental.appointment.link.copyFailed"));
    }
  };

  const view = link.data;
  return (
    <section className="grid gap-3" aria-labelledby="visit-link-title">
      <h2 id="visit-link-title" className="text-lg font-semibold">
        {t("dental.appointment.link.title")}
      </h2>
      <StaleDataNotice query={link} />
      {failedWithoutData(link) ? (
        <ErrorNotice error={link.error} onReload={() => void link.refetch()} />
      ) : link.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (
        <div className="grid gap-2 text-sm">
          <p>
            {view?.exists
              ? [
                  t("dental.appointment.link.active"),
                  view.expiresAt && t("dental.appointment.link.expires", { date: clinicStamp(view.expiresAt) }),
                ]
                  .filter(Boolean)
                  .join(", ")
              : t("dental.appointment.link.none")}
          </p>
          {createdUrl && (
            <div className="grid gap-1">
              <label htmlFor="visit-link-url" className="text-muted-foreground text-xs">
                {t("dental.appointment.link.newLink")}
              </label>
              <div className="flex gap-2">
                <input
                  id="visit-link-url"
                  readOnly
                  value={createdUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                />
                <Button type="button" variant="outline" onClick={() => void copy()}>
                  {t("dental.appointment.link.copy")}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setCreatedUrl(null)}>
                  {t("dental.appointment.link.dismiss")}
                </Button>
              </div>
            </div>
          )}
          {create.error && <ErrorNotice error={create.error} />}
          {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={create.isPending} onClick={() => void doCreate()}>
                {t(view?.exists ? "dental.appointment.link.regenerate" : "dental.appointment.link.create")}
              </Button>
              {view?.exists && (
                <>
                  <Button type="button" size="sm" variant="outline" onClick={() => setRevokeOpen(true)}>
                    {t("dental.appointment.link.revoke")}
                  </Button>
                  <span className="text-muted-foreground text-xs">{t("dental.appointment.link.regenerateHint")}</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={revokeOpen}
        onOpenChange={(next) => {
          setRevokeOpen(next);
          if (!next) revoke.reset();
        }}
      >
        {revokeOpen && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("dental.appointment.link.revokeTitle")}</DialogTitle>
              <DialogDescription>{t("dental.appointment.link.revokeBody")}</DialogDescription>
            </DialogHeader>
            {revoke.error && <ErrorNotice error={revoke.error} />}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRevokeOpen(false)}>
                {t("dental.appointment.link.revokeKeep")}
              </Button>
              <Button type="button" variant="destructive" disabled={revoke.isPending} onClick={() => void doRevoke()}>
                {t("dental.appointment.link.revokeConfirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
