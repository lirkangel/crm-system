import { useTranslation } from "react-i18next";
import { Notice } from "@/components/ui";

export function Invalid() {
  const { t } = useTranslation();
  return <Notice title={t("invalidTitle")} text={t("invalid")} />;
}
