import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import type { BookingStatus } from "../types";

const VARIANT: Record<BookingStatus, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "outline",
  CONFIRMED: "default",
  DECLINED: "destructive",
  EXPIRED: "secondary",
};

export function RequestStatusBadge({ status }: { status: BookingStatus }) {
  const { t } = useTranslation();
  return <Badge variant={VARIANT[status]}>{t(`dental.requests.status.${status}`)}</Badge>;
}
