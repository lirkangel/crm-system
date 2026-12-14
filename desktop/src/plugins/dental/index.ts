import { createElement } from "react";

import type { DesktopPlugin } from "@/plugins/types";
import { DayPage } from "./appointments/DayPage";
import { NewAppointmentPage } from "./appointments/NewAppointmentPage";
import { PatientsPage } from "./patients/PatientsPage";

/** Dental clinic plugin. */
export const dentalPlugin: DesktopPlugin = {
  id: "dental",
  labelKey: "nav.dental.group",
  nav: [
    { to: "/dental", labelKey: "nav.dental.appointments", permission: "dental.appointments.read", end: true },
    { to: "/dental/patients", labelKey: "nav.dental.patients", permission: "dental.patients.read" },
  ],
  routes: [
    { path: "/dental", permission: "dental.appointments.read", element: createElement(DayPage) },
    { path: "/dental/appointments/new", permission: "dental.appointments.write", element: createElement(NewAppointmentPage) },
    { path: "/dental/patients", permission: "dental.patients.read", element: createElement(PatientsPage) },
  ],
};
