import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { formatDateTimeVn } from "@/lib/format/date";
import { preArrivalScanPath } from "../api";
import { ErrorNotice } from "../ErrorNotice";
import {
  useCreateGuestLinkMutation,
  useGuestLink,
  usePreArrivalGuests,
  useRevokeGuestLinkMutation,
} from "../hooks";
import { displayDate } from "../today";
import type { PreArrivalGuestView } from "../types";
import { IdPhoto } from "./IdPhoto";

interface Props {
  reservationId: string;
  /** Hands a guest's online submission to the check-in dialog (Task 8). */
  onUseForCheckin?: (guest: PreArrivalGuestView) => void;
  /** Submissions already chosen for check-in. */
  selectedIds?: string[];
}

/** The guest link (create, copy, revoke) and what guests submitted through it. */
export function OnlineCheckinSection({ reservationId, onUseForCheckin, selectedIds = [] }: Props) {
  const { t, i18n } = useTranslation();
  const { currentUser } = useCurrentUser();
  const canManageLink = hasPermission(currentUser, "hotel.stays.checkin");
  const canReadSubmissions = hasPermission(currentUser, "hotel.stays.read");

  const link = useGuestLink(reservationId);
  const submissions = usePreArrivalGuests(reservationId, canReadSubmissions);
  const create = useCreateGuestLinkMutation();
  const revoke = useRevokeGuestLinkMutation();

  // The URL embeds the token: it lives only in the mutation result and is cleared when this
  // section goes away, the link is revoked or the user hides it.
  const resetCreate = create.reset;
  useEffect(() => resetCreate, [resetCreate]);

  const createdUrl = create.data?.url;

  const doCreate = async () => {
    try {
      await create.mutateAsync({ reservationId });
      toast.success(t("hotel.detail.online.linkCreated"));
    } catch {
      // shown through create.error below
    }
  };
  const doRevoke = async () => {
    try {
      await revoke.mutateAsync({ reservationId });
      create.reset();
      toast.success(t("hotel.detail.online.revoked"));
    } catch {
      // shown through revoke.error below
    }
  };
  const copy = async () => {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      toast.success(t("hotel.detail.online.copied"));
    } catch {
      toast.error(t("hotel.detail.online.copyFailed"));
    }
  };

  const view = link.data;
  return (
    <section className="grid gap-3" aria-labelledby="online-title">
      <h2 id="online-title" className="text-lg font-semibold">
        {t("hotel.detail.online.title")}
      </h2>

      {link.error ? (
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
                  t("hotel.detail.online.linkActive"),
                  view.createdAt && t("hotel.detail.online.created", { date: formatDateTimeVn(view.createdAt) }),
                  view.expiresAt && t("hotel.detail.online.expires", { date: formatDateTimeVn(view.expiresAt) }),
                ]
                  .filter(Boolean)
                  .join(", ")
              : t("hotel.detail.online.linkNone")}
          </p>
          {createdUrl && (
            <div className="grid gap-1">
              <label htmlFor="guest-link-url" className="text-muted-foreground text-xs">
                {t("hotel.detail.online.newLink")}
              </label>
              <div className="flex gap-2">
                <input
                  id="guest-link-url"
                  readOnly
                  value={createdUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                />
                <Button type="button" variant="outline" onClick={() => void copy()}>
                  {t("hotel.detail.online.copy")}
                </Button>
                <Button type="button" variant="ghost" onClick={() => create.reset()}>
                  {t("hotel.detail.online.dismiss")}
                </Button>
              </div>
            </div>
          )}
          {create.error && <ErrorNotice error={create.error} />}
          {revoke.error && <ErrorNotice error={revoke.error} />}
          {canManageLink && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={create.isPending} onClick={() => void doCreate()}>
                {t(view?.exists ? "hotel.detail.online.regenerate" : "hotel.detail.online.create")}
              </Button>
              {view?.exists && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={revoke.isPending}
                    onClick={() => void doRevoke()}
                  >
                    {t("hotel.detail.online.revoke")}
                  </Button>
                  <span className="text-muted-foreground text-xs">{t("hotel.detail.online.regenerateHint")}</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {canReadSubmissions && (
        <div className="grid gap-2">
          <h3 className="text-sm font-medium">{t("hotel.detail.online.preArrival")}</h3>
          {submissions.error ? (
            <ErrorNotice error={submissions.error} onReload={() => void submissions.refetch()} />
          ) : submissions.isLoading ? (
            <div role="status" className="text-muted-foreground text-sm">
              {t("common.loading")}
            </div>
          ) : (submissions.data ?? []).length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("hotel.detail.online.preArrivalEmpty")}</p>
          ) : (
            <ul className="grid gap-3">
              {(submissions.data ?? []).map((g) => (
                <li key={g.id} className="grid gap-2 rounded-md border p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid gap-0.5">
                      <span className="font-medium">{g.fullName}</span>
                      <span>
                        {t(`hotel.detail.idTypes.${g.idType}`)} <span>{g.idNumber}</span>
                      </span>
                      <span className="text-muted-foreground">
                        {t("hotel.detail.dateOfBirth")}: {displayDate(g.dateOfBirth)} · {g.nationality}
                      </span>
                      {g.address && <span className="text-muted-foreground">{g.address}</span>}
                      {g.visaNumber && (
                        <span className="text-muted-foreground">
                          {t("hotel.detail.visaNumber")}: {g.visaNumber}
                        </span>
                      )}
                      {g.entryDate && (
                        <span className="text-muted-foreground">
                          {t("hotel.detail.entryDate")}: {displayDate(g.entryDate)}
                        </span>
                      )}
                      <span className="text-muted-foreground text-xs">
                        {t("hotel.detail.online.submittedAt", { date: formatDateTimeVn(g.submittedAt) })}
                      </span>
                      {g.editedFields.length > 0 && (
                        <span className="text-xs text-amber-700">
                          {t("hotel.detail.online.edited", { fields: g.editedFields.map((f) => (i18n.exists(`hotel.detail.${f}`) ? t(`hotel.detail.${f}`) : f)).join(", ") })}
                        </span>
                      )}
                    </div>
                    {onUseForCheckin &&
                      (selectedIds.includes(g.id) ? (
                        <span className="text-muted-foreground text-xs">{t("hotel.detail.online.used")}</span>
                      ) : (
                        <Button type="button" size="sm" variant="outline" onClick={() => onUseForCheckin(g)}>
                          {t("hotel.detail.online.use")}
                        </Button>
                      ))}
                  </div>
                  {g.idScanId && <IdPhoto path={preArrivalScanPath(reservationId, g.id)} name={g.fullName} />}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
