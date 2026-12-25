import { useTranslation } from "react-i18next";
import type { Identity } from "@/api/checkin";
import { PassportIdentityForm } from "@/components/IdentityForm";
import { BackButton } from "@/components/ui";

export function PassportForm({
  submit,
  onBack,
}: {
  submit: (identity: Identity) => Promise<void>;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{t("passport.title")}</h2>
      <p className="text-sm text-slate-700">{t("passport.hint")}</p>
      <PassportIdentityForm submit={submit} />
      <BackButton onClick={onBack}>{t("adult.back")}</BackButton>
    </section>
  );
}
