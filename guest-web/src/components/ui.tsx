import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ErrorBoundary } from "./ErrorBoundary";

export const inputClass = "mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";

/** The frame of every page: its title and the language switch, then the page's `<main>`. */
export function PageFrame({ title, children }: { title: string; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const other = i18n.language === "vi" ? "en" : "vi";
  return (
    <div className="mx-auto min-h-screen max-w-md px-4 pb-10">
      <header className="flex items-center justify-between py-3">
        <h1 className="text-xl font-bold">{title}</h1>
        <button
          type="button"
          className="min-h-11 min-w-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          onClick={() => void i18n.changeLanguage(other)}
        >
          {t("lang.switch")}
        </button>
      </header>
      <ErrorBoundary>{children}</ErrorBoundary>
    </div>
  );
}

/** A screen that only tells the visitor something (link closed, not found); children go under the text. */
export function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="rounded-lg bg-white p-5 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2">{text}</p>
      {children}
    </section>
  );
}

export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

export function ErrorNote({ messageKey }: { messageKey: string | null }) {
  const { t } = useTranslation();
  if (!messageKey) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
      {t(messageKey)}
    </p>
  );
}

/** The one main button of a screen. */
export function PrimaryButton({ type = "button", ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">) {
  return (
    <button
      type={type}
      className="min-h-12 w-full rounded-lg bg-blue-700 px-4 text-base font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500"
      {...props}
    />
  );
}

/** The quiet way back (or past) under the main button. */
export function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 w-full text-sm text-slate-600">
      {children}
    </button>
  );
}
