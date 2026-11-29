import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import type { ReservationStatus } from "../types";

const VARIANT: Record<ReservationStatus, "default" | "secondary" | "outline" | "destructive"> = {
  CONFIRMED: "outline",
  CHECKED_IN: "default",
  CHECKED_OUT: "secondary",
  CANCELLED: "destructive",
};

export function StatusBadge({ status }: { status: ReservationStatus }) {
  const { t } = useTranslation();
  return <Badge variant={VARIANT[status]}>{t(`hotel.status.${status}`)}</Badge>;
}
