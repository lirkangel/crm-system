import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookingFailure, createRequest, getSlots, type BookingBody, type BookingReceipt, type SlotsView } from "@/api/booking";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Booked } from "./Booked";
import { Details } from "./Details";
import { PickTime } from "./PickTime";
import { emptyDraft, toStartsAt, type DetailsDraft } from "./model";

type Step = "loading" | "unavailable" | "failed" | "pick" | "details" | "call" | "booked";

/** The online booking flow at `/dat-lich` on the clinic's host. Everything typed lives in memory only. */
export function BookingApp() {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState<Step>("loading");
  const [slots, setSlots] = useState<SlotsView | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [draft, setDraft] = useState<DetailsDraft>(emptyDraft);
  const [pickMessage, setPickMessage] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [failNote, setFailNote] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
    document.title = t("booking.docTitle");
  }, [t, i18n.language]);

  /** Fetches the free times; returns them, or null after moving to the unavailable/failed screen. */
  const load = useCallback(async (): Promise<SlotsView | null> => {
    try {
      const s = await getSlots();
      if (s === "unavailable") {
        setStep("unavailable");
        return null;
      }
      setSlots(s);
      setFailNote(null);
      return s;
    } catch {
      setStep("failed");
      return null;
    }
  }, []);

  const start = useCallback(async () => {
    setStep("loading");
    const fresh = await load();
    if (fresh) {
      setDate(fresh.days[0]?.date ?? null);
      setTime(null);
      setStep("pick");
    }
  }, [load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void start();
  }, [start]);

  async function send() {
    if (!slots || !date || !time) return;
    setSendError(null);
    const body: BookingBody = {
      fullName: draft.fullName.trim(),
      phone: draft.phone.trim(),
      dateOfBirth: draft.dateOfBirth,
      reasonCode: draft.reasonCode as BookingBody["reasonCode"],
      ...(draft.note.trim() === "" ? {} : { note: draft.note }),
      startsAt: toStartsAt(date, time),
      consent: true,
      noticeVersion: slots.noticeVersion,
      website: draft.website,
    };
    try {
      setReceipt(await createRequest(body));
      setDraft(emptyDraft());
      setDate(null);
      setTime(null);
      setStep("booked");
    } catch (err) {
      const kind = err instanceof BookingFailure ? err.kind : "network";
      if (kind === "limit" || kind === "full") setStep("call");
      else if (kind === "slotTaken") {
        setTime(null);
        setPickMessage("booking.err.slotTaken");
        setFailNote("booking.err.slotTaken");
        const fresh = await load();
        if (fresh) {
          if (!fresh.days.some((d) => d.date === date)) setDate(fresh.days[0]?.date ?? null);
          setStep("pick");
        }
      } else if (kind === "noticeChanged") {
        // The text changed: the earlier tick no longer counts, so the patient reads and agrees again.
        setDraft((d) => ({ ...d, consent: false }));
        setSendError("booking.err.noticeChanged");
        setPickMessage("booking.err.noticeChanged");
        setFailNote("booking.err.noticeChanged");
        await load();
      } else setSendError(kind === "invalid" ? "booking.err.invalid" : "common.error");
    }
  }

  const other = i18n.language === "vi" ? "en" : "vi";
  let body: React.ReactNode;
  switch (step) {
    case "loading":
      body = <p>{t("common.loading")}</p>;
      break;
    case "unavailable":
      body = <Notice title="booking.unavailableTitle" text="booking.unavailable" />;
      break;
    case "call":
      body = <Notice title="booking.callTitle" text="booking.callClinic" phone={slots?.clinicPhone} />;
      break;
    case "failed":
      body = (
        <div className="space-y-3">
          {failNote && <p role="alert">{t(failNote)}</p>}
          <p role="alert">{t("common.error")}</p>
          <button type="button" className="min-h-11 rounded-lg border bg-white px-4" onClick={() => void start()}>
            {t("common.retry")}
          </button>
        </div>
      );
      break;
    case "pick":
      body =
        slots && slots.days.length === 0 ? (
          <Notice title="booking.callTitle" text="booking.noSlots" phone={slots?.clinicPhone} />
        ) : (
          <PickTime
            days={slots?.days ?? []}
            date={date}
            time={time}
            message={pickMessage}
            onPick={(d, tm) => {
              setDate(d);
              setTime(tm);
              setPickMessage(null);
            }}
            onNext={() => {
              setSendError(null);
              setStep("details");
            }}
          />
        );
      break;
    case "details":
      body =
        date && time ? (
          <Details
            draft={draft}
            date={date}
            time={time}
            error={sendError}
            onChange={(fn) => setDraft(fn)}
            onSend={send}
            onBack={() => setStep("pick")}
          />
        ) : null;
      break;
    case "booked":
      body = receipt ? <Booked receipt={receipt} /> : null;
      break;
  }

  return (
    <div className="mx-auto min-h-screen max-w-md px-4 pb-10">
      <header className="flex items-center justify-between py-3">
        <h1 className="text-xl font-bold">{slots?.clinicName ?? t("booking.title")}</h1>
        <button
          type="button"
          className="min-h-11 min-w-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          onClick={() => void i18n.changeLanguage(other)}
        >
          {t("lang.switch")}
        </button>
      </header>
      <ErrorBoundary>
        <main>{body}</main>
      </ErrorBoundary>
    </div>
  );
}

function Notice({ title, text, phone }: { title: string; text: string; phone?: string | null }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-lg bg-white p-5 text-center">
      <h2 className="text-lg font-semibold">{t(title)}</h2>
      <p className="mt-2">{t(text)}</p>
      {phone && (
        <p className="mt-3">
          <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="inline-block min-h-11 font-semibold text-blue-700 underline">
            {t("booking.callPhone", { phone })}
          </a>
        </p>
      )}
    </section>
  );
}
