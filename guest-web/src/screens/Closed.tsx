import { useTranslation } from "react-i18next";
import { Notice } from "@/components/ui";

export function Closed() {
  const { t } = useTranslation();
  return <Notice title={t("closedTitle")} text={t("closed")} />;
}
