import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { REASON_CODES } from "../model";
import { Choice, ErrorNote, Field, inputClass } from "../ui";
import { formatStartsAt, latestDob, toStartsAt, validateDetails, type DetailsDraft } from "./model";

// TODO(legal): Mathisterben to review before go-live. The booking notice (i18n `booking.consent.text`) is a plain
// draft and is NOT legally approved. NOTICE VERSION: change the text => bump the server's booking notice version
// (`booking-2026-11`, sent back by GET /booking/slots); the page sends the version the server gave it.
export function Details({
  draft,
  date,
  time,
  error,
  onChange,
  onSend,
  onBack,
}: {
  draft: DetailsDraft;
  date: string;
  time: string;
  error: string | null;
  onChange: (fn: (d: DetailsDraft) => DetailsDraft) => void;
  /** Resolves when the attempt has ended, whatever the outcome; the app shows any error. */
  onSend: () => Promise<void>;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const valid = Object.keys(validateDetails(draft)).length === 0;
  const set = <K extends keyof DetailsDraft>(k: K, v: DetailsDraft[K]) => onChange((d) => ({ ...d, [k]: v }));
  const when = formatStartsAt(toStartsAt(date, time));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await onSend();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} className="space-y-4" noValidate>
      <h2 className="text-lg font-semibold">{t("booking.details.title")}</h2>
      <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{t("booking.details.chosen", { time: when.time, date: when.date })}</p>
      <Field id="b-name" label={t("booking.fullName")}>
        <input id="b-name" className={inputClass} value={draft.fullName} maxLength={200} autoComplete="name" onChange={(e) => set("fullName", e.target.value)} />
      </Field>
      <Field id="b-phone" label={t("booking.phone")}>
        <input id="b-phone" type="tel" inputMode="tel" className={inputClass} value={draft.phone} maxLength={20} autoComplete="tel" onChange={(e) => set("phone", e.target.value)} />
      </Field>
      <Field id="b-dob" label={t("booking.dob")}>
        <input id="b-dob" type="date" className={inputClass} value={draft.dateOfBirth} max={latestDob()} autoComplete="bday" onChange={(e) => set("dateOfBirth", e.target.value)} />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("booking.reason")}</legend>
        <div className="space-y-2" role="radiogroup" aria-label={t("booking.reason")}>
          {REASON_CODES.map((code) => (
            <Choice key={code} name="b-reason" label={t(`dental.reason.${code}`)} checked={draft.reasonCode === code} onChange={() => set("reasonCode", code)} />
          ))}
        </div>
      </fieldset>
      <Field id="b-note" label={t("booking.note")}>
        <textarea id="b-note" className={inputClass + " min-h-24"} value={draft.note} onChange={(e) => set("note", e.target.value)} />
      </Field>
      <p className={`text-right text-xs ${draft.note.length > 500 ? "text-red-700" : "text-slate-600"}`}>{draft.note.length}/500</p>
      {/* Honeypot: off-screen, unreachable by keyboard and hidden from assistive tech. The DOM name and id are
          deliberately meaningless so form fillers do not fill it; the JSON field is still `website`. */}
      <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
        <input type="text" id="hp_extra" name="hp_extra" tabIndex={-1} autoComplete="off" value={draft.website} onChange={(e) => set("website", e.target.value)} />
      </div>
      <div className="rounded-lg border border-slate-300 bg-white p-4">
        <h3 className="text-sm font-semibold">{t("booking.consent.title")}</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">{t("booking.consent.text")}</p>
        <label className="mt-3 flex min-h-11 items-center gap-3 text-sm font-medium">
          <input type="checkbox" className="size-6 shrink-0" checked={draft.consent} onChange={(e) => set("consent", e.target.checked)} />
          <span>{t("booking.consent.label")}</span>
        </label>
      </div>
      <ErrorNote messageKey={error} />
      <button
        type="submit"
        disabled={!valid || busy}
        className="min-h-12 w-full rounded-lg bg-blue-700 px-4 text-base font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
      >
        {busy ? t("action.sending") : t("booking.submit")}
      </button>
      <button type="button" onClick={onBack} className="min-h-11 w-full text-sm text-slate-600">
        {t("dental.back")}
      </button>
    </form>
  );
}
