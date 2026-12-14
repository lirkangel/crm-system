import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import type { AppointmentStatus } from "../types";

const VARIANT: Record<AppointmentStatus, "default" | "secondary" | "outline" | "destructive"> = {
  BOOKED: "outline",
  ARRIVED: "default",
  NO_SHOW: "secondary",
  CANCELLED: "destructive",
};

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  const { t } = useTranslation();
  return <Badge variant={VARIANT[status]}>{t(`dental.appointments.status.${status}`)}</Badge>;
}
