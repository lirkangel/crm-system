import { useTranslation } from "react-i18next";
import { BackButton, PrimaryButton } from "@/components/ui";

/** A radio row with a 44px touch target. */
export function Choice({
  name,
  label,
  checked,
  onChange,
  type = "radio",
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
  type?: "radio" | "checkbox";
}) {
  return (
    <label className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 text-base">
      <input type={type} name={name} className="size-5 shrink-0" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

export function Nav({ onNext, onBack, canNext }: { onNext: () => void; onBack: () => void; canNext: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2 pt-2">
      <PrimaryButton disabled={!canNext} onClick={onNext}>
        {t("dental.next")}
      </PrimaryButton>
      <BackButton onClick={onBack}>{t("dental.back")}</BackButton>
    </div>
  );
}
