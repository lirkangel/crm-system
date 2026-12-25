import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError, type Identity, type ScanResult } from "@/api/checkin";
import { countries } from "@/lib/countries";
import { ConsentNotice } from "./ConsentNotice";
import { ErrorNote, Field, inputClass, PrimaryButton } from "./ui";

const pad = (n: number) => String(n).padStart(2, "0");
/** Local calendar date as yyyy-mm-dd, {@code daysAgo} days back (not UTC: a late-evening guest is still "today"). */
const localDate = (daysAgo = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

type Submit = (identity: Identity) => Promise<void>;
type Fields = Record<"idNumber" | "fullName" | "dateOfBirth" | "nationality" | "address" | "visaNumber" | "entryDate", string>;

const EMPTY: Fields = {
  idNumber: "",
  fullName: "",
  dateOfBirth: "",
  nationality: "",
  address: "",
  visaNumber: "",
  entryDate: "",
};

const orNull = (s: string) => (s.trim() === "" ? null : s.trim());

/** What the two forms share: the typed values, the consent tick and one send at a time. */
function useIdentityForm(initial: Partial<Fields>, document: Pick<Identity, "idType" | "idScanId">, submit: Submit) {
  const [v, setV] = useState<Fields>({ ...EMPTY, ...initial });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((o) => ({ ...o, [k]: e.target.value }));

  const isVn = v.nationality === "VN";
  const complete =
    v.idNumber.trim() !== "" &&
    v.fullName.trim() !== "" &&
    v.dateOfBirth !== "" &&
    v.nationality !== "" &&
    (!isVn || v.address.trim() !== "");
  const canSend = complete && consent && !busy;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSend || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await submit({
        ...document,
        idNumber: v.idNumber.trim(),
        fullName: v.fullName.trim(),
        dateOfBirth: v.dateOfBirth,
        nationality: v.nationality,
        address: orNull(v.address),
        visaNumber: orNull(v.visaNumber),
        entryDate: v.entryDate === "" ? null : v.entryDate,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : "common.error");
      setBusy(false);
    } finally {
      inFlight.current = false;
    }
  }

  return { v, set, isVn, consent, setConsent, busy, error, canSend, onSubmit };
}

type IdentityFormState = ReturnType<typeof useIdentityForm>;

/**
 * The fields every document has, then the ones of this document (children), consent and Send. Client hints mirror
 * the server's rules (a Vietnamese citizen needs an address); the server stays authoritative.
 */
function IdentityFrame({ form, children }: { form: IdentityFormState; children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const list = useMemo(() => countries(i18n.language), [i18n.language]);
  const { v, set } = form;
  return (
    <form onSubmit={form.onSubmit} className="space-y-4" noValidate>
      <Field id="f-idNumber" label={t("field.idNumber")}>
        <input id="f-idNumber" className={inputClass} value={v.idNumber} onChange={set("idNumber")} maxLength={32} autoComplete="off" required />
      </Field>
      <Field id="f-fullName" label={t("field.fullName")}>
        <input id="f-fullName" className={inputClass} value={v.fullName} onChange={set("fullName")} maxLength={200} autoComplete="off" required />
      </Field>
      <Field id="f-dob" label={t("field.dateOfBirth")}>
        <input id="f-dob" type="date" className={inputClass} value={v.dateOfBirth} onChange={set("dateOfBirth")} max={localDate(1)} required />
      </Field>
      <Field id="f-nat" label={t("field.nationality")}>
        <select id="f-nat" className={inputClass} value={v.nationality} onChange={set("nationality")} required>
          <option value="" disabled />
          {list.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      {children}
      <ConsentNotice checked={form.consent} onChange={form.setConsent} />
      <ErrorNote messageKey={form.error} />
      <PrimaryButton type="submit" disabled={!form.canSend}>
        {form.busy ? t("action.sending") : t("action.send")}
      </PrimaryButton>
    </form>
  );
}

function AddressField({ form }: { form: IdentityFormState }) {
  const { t } = useTranslation();
  return (
    <Field id="f-address" label={t("field.address")}>
      <input id="f-address" className={inputClass} value={form.v.address} onChange={form.set("address")} maxLength={500} autoComplete="off" required={form.isVn} />
    </Field>
  );
}

/** Checks and sends what was read from a CCCD photo. */
export function ScannedIdentityForm({ scan, submit }: { scan: ScanResult; submit: Submit }) {
  const f = scan.fields;
  const form = useIdentityForm(
    {
      idNumber: f.idNumber ?? "",
      fullName: f.fullName ?? "",
      dateOfBirth: f.dateOfBirth ?? "",
      nationality: f.nationality ?? "VN",
      address: f.address ?? "",
    },
    { idType: (f.idType as Identity["idType"]) ?? "CCCD", idScanId: scan.scanId },
    submit,
  );
  return (
    <IdentityFrame form={form}>
      <AddressField form={form} />
    </IdentityFrame>
  );
}

/**
 * A typed passport. The holder may leave visa and entry date empty before arrival: the front desk completes them.
 * The entry date is not in the future, and only a Vietnamese citizen is asked for an address.
 */
export function PassportIdentityForm({ submit }: { submit: Submit }) {
  const { t } = useTranslation();
  const form = useIdentityForm({}, { idType: "PASSPORT", idScanId: null }, submit);
  return (
    <IdentityFrame form={form}>
      {form.isVn && <AddressField form={form} />}
      <Field id="f-visa" label={t("field.visaNumber")}>
        <input id="f-visa" className={inputClass} value={form.v.visaNumber} onChange={form.set("visaNumber")} maxLength={32} autoComplete="off" />
      </Field>
      <Field id="f-entry" label={t("field.entryDate")}>
        <input id="f-entry" type="date" className={inputClass} value={form.v.entryDate} onChange={form.set("entryDate")} max={localDate()} />
      </Field>
      <p className="text-sm text-slate-600">{t("passport.visaLater")}</p>
    </IdentityFrame>
  );
}
