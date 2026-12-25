import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { checkPrevious, failureKey, VisitError, type PreviousAnswers } from "@/api/visit";
import { BackButton, ErrorNote, Field, PrimaryButton, inputClass } from "@/components/ui";

const pad = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * "Is this your date of birth?" for a returning patient. A match brings back the earlier allergies and medicines
 * (and the reason only from this appointment's own form; never identity). The server counts wrong tries and locks after five; the form then starts empty.
 */
export function DobCheck({
  onResult,
  onSkip,
  onLocked,
  onFatal,
}: {
  /** The earlier answers, or null when the server had none to give. */
  onResult: (previous: PreviousAnswers | null) => void;
  onSkip: () => void;
  onLocked: () => void;
  onFatal: (failure: "invalid" | "closed") => void;
}) {
  const { t } = useTranslation();
  const [dob, setDob] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<{ key: string } | null>(null);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (dob === "" || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      onResult(await checkPrevious(dob));
    } catch (err) {
      const failure = err instanceof VisitError ? err.failure : "error";
      if (failure === "locked") onLocked();
      else if (failure === "closed" || failure === "invalid") onFatal(failure);
      else setError({ key: failure === "mismatch" ? "dental.err.mismatch" : failureKey(failure) });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={check} className="space-y-4" noValidate>
      <h2 className="text-lg font-semibold">{t("dental.dob.title")}</h2>
      <p className="text-sm text-slate-700">{t("dental.dob.hint")}</p>
      <Field id="d-dob" label={t("dental.dob.label")}>
        <input id="d-dob" type="date" className={inputClass} value={dob} max={today()} onChange={(e) => setDob(e.target.value)} />
      </Field>
      <ErrorNote messageKey={error?.key ?? null} />
      <PrimaryButton type="submit" disabled={dob === "" || busy}>
        {t("dental.dob.check")}
      </PrimaryButton>
      <BackButton onClick={onSkip}>{t("dental.dob.skip")}</BackButton>
    </form>
  );
}

