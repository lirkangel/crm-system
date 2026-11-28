import { useTranslation } from "react-i18next";
import type { SlotDay } from "@/api/booking";
import { dayMonth, weekdayOf } from "./model";

export function PickTime({
  days,
  date,
  time,
  message,
  onPick,
  onNext,
}: {
  days: SlotDay[];
  date: string | null;
  time: string | null;
  message: string | null;
  onPick: (date: string, time: string | null) => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  const day = days.find((d) => d.date === date);
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{t("booking.pick.title")}</h2>
      {message && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {t(message)}
        </p>
      )}
      <p className="text-sm text-slate-700">{t("booking.pick.day")}</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label={t("booking.pick.day")}>
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            aria-pressed={d.date === date}
            onClick={() => onPick(d.date, d.date === date ? time : null)}
            className={`min-h-14 min-w-16 shrink-0 rounded-lg border px-3 text-sm ${
              d.date === date ? "border-blue-700 bg-blue-700 text-white" : "border-slate-300 bg-white"
            }`}
          >
            <span className="block font-semibold">{t(`booking.weekday.${weekdayOf(d.date)}`)}</span>
            <span className="block">{dayMonth(d.date)}</span>
          </button>
        ))}
      </div>
      {day && (
        <>
          <p className="text-sm text-slate-700">{t("booking.pick.time")}</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label={t("booking.pick.time")}>
            {day.slots.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === time}
                onClick={() => onPick(day.date, s)}
                className={`min-h-11 rounded-lg border px-2 text-base ${
                  s === time ? "border-blue-700 bg-blue-700 text-white" : "border-slate-300 bg-white"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </>
      )}
      <button
        type="button"
        disabled={!day || !time}
        onClick={onNext}
        className="min-h-12 w-full rounded-lg bg-blue-700 px-4 text-base font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
      >
        {t("dental.next")}
      </button>
    </section>
  );
}
