import { useTranslation } from "react-i18next";
import { Notice } from "@/components/ui";

export function Closed() {
  const { t } = useTranslation();
  return <Notice title={t("dental.closedTitle")} text={t("dental.closed")} />;
}

export function Invalid() {
  const { t } = useTranslation();
  return <Notice title={t("dental.invalidTitle")} text={t("dental.invalid")} />;
}
