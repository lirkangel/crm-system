import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { describeError } from "@/api/errors";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { clinicToday, toClinicDateTime } from "../clinicTime";
import { useBookAppointment, usePatientSearch } from "../hooks";
import { PatientForm } from "../patients/PatientForm";
import {
  EMPTY_PATIENT,
  PATIENT_FIELDS,
  toPatientRequest,
  validatePatient,
  type PatientFormErrors,
  type PatientFormValue,
} from "../patients/patientFormModel";
import type { BookRequest, PatientSearch, PatientView } from "../types";

const SEARCH_DEBOUNCE_MS = 300;
const MIN_DURATION = 5;
const MAX_DURATION = 480;
const PHONE_LIKE = /^[\d+\s().-]+$/;
/** The server's Vietnamese mobile rule (Phones.java): 0 or +84, a mobile prefix, eight more digits. */
const VN_MOBILE = /^(?:\+84|0)[35789]\d{8}$/;

/** Whether the server would accept this phone; it ignores spaces, dots and dashes and refuses anything else. */
function isSearchablePhone(q: string): boolean {
  return VN_MOBILE.test(q.replace(/[\s.-]/g, ""));
}

/** The patient-form field named by a server field path such as "newPatient.phone". */
function patientFieldOf(err: unknown): (typeof PATIENT_FIELDS)[number] | null {
  if (!(err instanceof ApiError) || !err.field?.startsWith("newPatient.")) return null;
  const last = err.field.split(".").pop();
  return PATIENT_FIELDS.find((f) => f === last) ?? null;
}

export function NewAppointmentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentUser } = useCurrentUser();
  const canSearch = hasPermission(currentUser, "dental.patients.read");
  const book = useBookAppointment();

  const [date, setDate] = useState(() => clinicToday());
  const [time, setTime] = useState("09:00");
  const [duration, setDuration] = useState("30");
  const [dentist, setDentist] = useState("");
  const [reason, setReason] = useState("");
  // Without dental.patients.read there is nothing to search, so the inline new patient is the only way.
  const [newPatientMode, setNewPatientMode] = useState(!canSearch);
  const [patient, setPatient] = useState<PatientView | null>(null);
  const [newPatient, setNewPatient] = useState<PatientFormValue>(EMPTY_PATIENT);
  const [patientErrors, setPatientErrors] = useState<PatientFormErrors>({});
  const [formErrors, setFormErrors] = useState<{ date?: string; time?: string; duration?: string; patient?: string }>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  // A double click lands twice before isPending re-renders the button disabled: this guard sees it at once.
  const submitting = useRef(false);

  const submit = async () => {
    if (submitting.current) return;
    const errs: typeof formErrors = {};
    if (!date) errs.date = t("dental.newAppointment.required");
    if (!time) errs.time = t("dental.newAppointment.required");
    const minutes = Number(duration);
    if (!Number.isInteger(minutes) || minutes < MIN_DURATION || minutes > MAX_DURATION) {
      errs.duration = t("dental.newAppointment.invalidDuration", { min: MIN_DURATION, max: MAX_DURATION });
    }
    let nextPatientErrors: PatientFormErrors = {};
    if (newPatientMode) {
      nextPatientErrors = validatePatient(newPatient, t("dental.patients.required"));
    } else if (!patient) {
      errs.patient = t("dental.newAppointment.patientRequired");
    }
    setFormErrors(errs);
    setPatientErrors(nextPatientErrors);
    setSubmitError(null);
    if (Object.keys(errs).length > 0 || Object.keys(nextPatientErrors).length > 0) return;

    const body: BookRequest = {
      ...(newPatientMode ? { newPatient: toPatientRequest(newPatient) } : { patientId: patient?.id }),
      startsAt: toClinicDateTime(date, time),
      durationMinutes: minutes,
      dentist: dentist.trim() || null,
      reason: reason.trim() || null,
    };
    submitting.current = true;
    try {
      const created = await book.mutateAsync(body);
      toast.success(t("dental.newAppointment.created"));
      navigate(`/dental/appointments/${created.id}`);
    } catch (err) {
      const field = newPatientMode ? patientFieldOf(err) : null;
      if (field) setPatientErrors({ [field]: describeError(err, t) });
      else setSubmitError(err);
    } finally {
      submitting.current = false;
    }
  };

  return (
    <div className="grid max-w-3xl gap-4 p-6">
      <h1 className="text-xl font-semibold">{t("dental.newAppointment.title")}</h1>
      {submitError != null && <ErrorNotice error={submitError} />}
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid gap-1">
          <Label htmlFor="na-date">{t("dental.newAppointment.date")}</Label>
          <Input id="na-date" type="date" value={date} aria-invalid={!!formErrors.date} onChange={(e) => setDate(e.target.value)} className="w-44" />
          {formErrors.date && <p className="text-destructive text-xs">{formErrors.date}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="na-time">{t("dental.newAppointment.time")}</Label>
          <Input id="na-time" type="time" value={time} aria-invalid={!!formErrors.time} onChange={(e) => setTime(e.target.value)} className="w-32" />
          {formErrors.time && <p className="text-destructive text-xs">{formErrors.time}</p>}
        </div>
        <div className="grid gap-1">
          <Label htmlFor="na-duration">{t("dental.newAppointment.duration")}</Label>
          <Input
            id="na-duration"
            type="number"
            min={MIN_DURATION}
            max={MAX_DURATION}
            value={duration}
            aria-invalid={!!formErrors.duration}
            onChange={(e) => setDuration(e.target.value)}
            className="w-28"
          />
          {formErrors.duration && <p className="text-destructive text-xs">{formErrors.duration}</p>}
        </div>
      </div>
      <p className="text-muted-foreground text-xs">{t("dental.newAppointment.clinicTimeHint")}</p>
      <div className="grid gap-1">
        <Label htmlFor="na-dentist">{t("dental.newAppointment.dentist")}</Label>
        <Input id="na-dentist" value={dentist} maxLength={200} onChange={(e) => setDentist(e.target.value)} />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="na-reason">{t("dental.newAppointment.reason")}</Label>
        <Input id="na-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      </div>

      <section className="grid gap-3 rounded-md border p-3">
        <h2 className="font-medium">{t("dental.newAppointment.patient")}</h2>
        {canSearch && (
          <div className="flex gap-2">
            <Button type="button" variant={newPatientMode ? "outline" : "default"} onClick={() => setNewPatientMode(false)}>
              {t("dental.newAppointment.existingPatient")}
            </Button>
            <Button type="button" variant={newPatientMode ? "default" : "outline"} onClick={() => setNewPatientMode(true)}>
              {t("dental.newAppointment.newPatient")}
            </Button>
          </div>
        )}
        {newPatientMode ? (
          <PatientForm value={newPatient} onChange={setNewPatient} errors={patientErrors} idPrefix="na-patient" />
        ) : (
          <>
            <PatientPicker selected={patient} onSelect={setPatient} />
            {formErrors.patient && <p className="text-destructive text-xs">{formErrors.patient}</p>}
          </>
        )}
      </section>

      <div className="flex gap-2">
        <Button type="button" variant="outline" asChild>
          <Link to="/dental">{t("common.cancel")}</Link>
        </Button>
        <Button type="button" onClick={() => void submit()} disabled={book.isPending}>
          {book.isPending ? t("dental.newAppointment.creating") : t("dental.newAppointment.create")}
        </Button>
      </div>
    </div>
  );
}

function PatientPicker({
  selected,
  onSelect,
}: {
  selected: PatientView | null;
  onSelect: (p: PatientView) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [text]);
  // A phone number searches by phone, anything else by name.
  const phoneLike = PHONE_LIKE.test(q);
  // A number the server would refuse (still being typed, or not a mobile) is not searched.
  const typingPhone = phoneLike && !isSearchablePhone(q);
  const query: PatientSearch = phoneLike ? { phone: q } : { q };
  const patients = usePatientSearch(query, q !== "" && !typingPhone);

  return (
    <div className="grid gap-2">
      <Input
        type="search"
        value={text}
        placeholder={t("dental.newAppointment.searchPlaceholder")}
        aria-label={t("dental.newAppointment.searchPatient")}
        onChange={(e) => setText(e.target.value)}
        className="max-w-sm"
      />
      {q === "" ? (
        <p className="text-muted-foreground text-sm">{t("dental.patients.searchHint")}</p>
      ) : typingPhone ? (
        <p className="text-muted-foreground text-sm">{t("dental.newAppointment.phoneHint")}</p>
      ) : (
        <>
          <StaleDataNotice query={patients} />
          {failedWithoutData(patients) ? (
            <ErrorNotice error={patients.error} onReload={() => void patients.refetch()} />
          ) : patients.isLoading ? (
            <div role="status" className="text-muted-foreground text-sm">
              {t("common.loading")}
            </div>
          ) : (patients.data ?? []).length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("dental.patients.empty")}</p>
          ) : (
            <ul className="grid gap-1">
              {(patients.data ?? []).map((p) => (
                <li key={p.id}>
                  <Button
                    type="button"
                    variant={selected?.id === p.id ? "default" : "outline"}
                    aria-pressed={selected?.id === p.id}
                    onClick={() => onSelect(p)}
                  >
                    {p.fullName}
                  </Button>
                  <span className="text-muted-foreground ml-2 text-sm">{p.phone}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {selected && (
        <p className="text-sm">
          {t("dental.newAppointment.selected", { name: selected.fullName, phone: selected.phone })}
        </p>
      )}
    </div>
  );
}
