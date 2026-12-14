import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "@/api/client";
import { isVersionConflict } from "@/api/errors";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { AuthorizedImage } from "@/components/AuthorizedImage";
import { Button } from "@/components/ui/button";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { displayDate } from "@/plugins/hotel/today";
import { previsitScanPath } from "../api";
import { clinicDate, clinicTimeOfDay } from "../clinicTime";
import { usePrevisit } from "../hooks";
import { dentalKeys } from "../keys";
import type { AppointmentView } from "../types";
import { ApplyPrevisitDialog } from "./ApplyPrevisitDialog";

const clinicStamp = (iso: string) => `${displayDate(clinicDate(iso))} ${clinicTimeOfDay(iso)}`;
const EDITABLE_FIELDS = ["fullName", "dateOfBirth", "idType", "idNumber", "nationality", "address"];

function countryName(code: string, language: string): string {
  try {
    return new Intl.DisplayNames([language], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm whitespace-pre-line">{children}</dd>
    </div>
  );
}

interface Props {
  appointment: Pick<AppointmentView, "id" | "status" | "previsit" | "patientName">;
}

/**
 * The patient's submitted pre-visit form (health and identity data) and Apply. Renders, and fetches, only for a
 * SUBMITTED form and a user with dental.previsit.read. The form is never kept once this unmounts (gcTime 0).
 */
export function PrevisitSection({ appointment }: Props) {
  const { currentUser } = useCurrentUser();
  const canRead = hasPermission(currentUser, "dental.previsit.read") && appointment.previsit === "SUBMITTED";
  if (!canRead) return null;
  const canApply =
    hasPermission(currentUser, "dental.patients.write") &&
    (appointment.status === "BOOKED" || appointment.status === "ARRIVED");
  return <PrevisitBody appointmentId={appointment.id} patientName={appointment.patientName} canApply={canApply} />;
}

function PrevisitBody({
  appointmentId,
  patientName,
  canApply,
}: {
  appointmentId: string;
  patientName: string;
  canApply: boolean;
}) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const query = usePrevisit(appointmentId);
  const [applyOpen, setApplyOpen] = useState(false);
  const [scanShown, setScanShown] = useState(false);
  const [refusal, setRefusal] = useState<unknown>(null);

  // The form changed (DENTAL_FORM_CHANGED) or the patient did (409): read the form again. A refused state means the
  // appointment moved on, so reload it too (its key is the prefix of the form's).
  const onRefused = (err: unknown) => {
    setRefusal(err);
    if (err instanceof ApiError && err.code === "DENTAL_INVALID_STATE") {
      void qc.invalidateQueries({ queryKey: dentalKeys.appointment(appointmentId) });
    } else if ((err instanceof ApiError && err.code === "DENTAL_FORM_CHANGED") || isVersionConflict(err)) {
      void qc.invalidateQueries({ queryKey: dentalKeys.previsit(appointmentId) });
    }
  };

  const form = query.data;
  const p = "dental.appointment.previsit.";
  return (
    <section className="grid gap-3" aria-labelledby="previsit-title">
      <h2 id="previsit-title" className="text-lg font-semibold">
        {t(`${p}title`)}
      </h2>
      <StaleDataNotice query={query} />
      {failedWithoutData(query) ? (
        <ErrorNotice error={query.error} onReload={() => void query.refetch()} />
      ) : !form ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (
        <>
          {refusal != null && (
            <ErrorNotice
              error={refusal}
              onReload={() => {
                setRefusal(null);
                void query.refetch();
              }}
            />
          )}
          <dl className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {form.identity ? (
              <>
                <Row label={t(`${p}fullName`)}>{form.identity.fullName}</Row>
                <Row label={t(`${p}dateOfBirth`)}>{displayDate(form.identity.dateOfBirth)}</Row>
                <Row label={t(`${p}idType`)}>{t(`${p}idTypes.${form.identity.idType}`, { defaultValue: form.identity.idType })}</Row>
                <Row label={t(`${p}idNumber`)}>{form.identity.idNumber}</Row>
                <Row label={t(`${p}nationality`)}>{countryName(form.identity.nationality, i18n.language)}</Row>
                <Row label={t(`${p}address`)}>{form.identity.address ?? ""}</Row>
              </>
            ) : (
              <p className="text-muted-foreground text-sm md:col-span-2">{t(`${p}noIdentity`)}</p>
            )}
            {form.parentName && <Row label={t(`${p}parentName`)}>{form.parentName}</Row>}
            {form.parentPhone && <Row label={t(`${p}parentPhone`)}>{form.parentPhone}</Row>}
            {form.phone && <Row label={t(`${p}phone`)}>{form.phone}</Row>}
            <Row label={t(`${p}allergies`)}>
              {form.allergies.none || !form.allergies.items?.length
                ? t(`${p}noAllergies`)
                : [
                    ...form.allergies.items
                      .filter((code) => code !== "OTHER" || !form.allergies.otherText)
                      .map((code) => t(`${p}allergyCodes.${code}`, { defaultValue: code })),
                    ...(form.allergies.items.includes("OTHER") && form.allergies.otherText
                      ? [t(`${p}allergyOther`, { text: form.allergies.otherText })]
                      : []),
                  ].join(", ")}
            </Row>
            <Row label={t(`${p}medicines`)}>
              {form.medicines.none || !form.medicines.text ? t(`${p}noMedicines`) : form.medicines.text}
            </Row>
            <Row label={t(`${p}reason`)}>
              {form.reason.text
                ? t(`${p}reasonText`, {
                    reason: t(`${p}reasonCodes.${form.reason.code}`, { defaultValue: form.reason.code }),
                    text: form.reason.text,
                  })
                : t(`${p}reasonCodes.${form.reason.code}`, { defaultValue: form.reason.code })}
            </Row>
          </dl>

          {form.editedFields.length > 0 && (
            <p className="text-sm text-amber-800 dark:text-amber-200">
              {t(`${p}edited`)}:{" "}
              {form.editedFields
                .map((f) => (EDITABLE_FIELDS.includes(f) ? t(`${p}${f}`) : f))
                .join(", ")}
            </p>
          )}

          <p className="text-muted-foreground text-xs">
            {t(`${p}consent`, { date: clinicStamp(form.consentAt), version: form.noticeVersion })}
            {" · "}
            {t(`${p}submitted`, { date: clinicStamp(form.submittedAt) })}
          </p>

          {form.hasIdScan && (
            <div className="grid gap-2">
              <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => setScanShown((s) => !s)}>
                {t(scanShown ? `${p}hideScan` : `${p}showScan`)}
              </Button>
              {scanShown && (
                <AuthorizedImage
                  path={previsitScanPath(appointmentId)}
                  alt={t(`${p}scanAlt`)}
                  notFoundText={t(`${p}noScan`)}
                  className="max-h-64 w-fit rounded-md border"
                />
              )}
            </div>
          )}

          {canApply && (
            <div>
              <Button
                type="button"
                onClick={() => {
                  setRefusal(null);
                  setApplyOpen(true);
                }}
              >
                {t(`${p}apply`)}
              </Button>
            </div>
          )}
          <ApplyPrevisitDialog form={form} patientName={patientName} open={applyOpen} onOpenChange={setApplyOpen} onRefused={onRefused} />
        </>
      )}
    </section>
  );
}
