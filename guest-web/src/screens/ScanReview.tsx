import { useTranslation } from "react-i18next";
import type { Identity, ScanResult } from "@/api/checkin";
import { ScannedIdentityForm } from "@/components/IdentityForm";
import { BackButton } from "@/components/ui";

export function ScanReview({
  scan,
  submit,
  onBack,
}: {
  scan: ScanResult;
  submit: (identity: Identity) => Promise<void>;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{t("scan.reviewTitle")}</h2>
      <p className="text-sm text-slate-700">{t("scan.reviewHint")}</p>
      <ScannedIdentityForm scan={scan} submit={submit} />
      <BackButton onClick={onBack}>{t("adult.back")}</BackButton>
    </section>
  );
}
