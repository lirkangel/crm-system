import { createElement } from "react";
import { useParams } from "react-router";

import type { DesktopPlugin } from "@/plugins/types";
import { AppointmentPage } from "./appointments/AppointmentPage";
import { DayPage } from "./appointments/DayPage";
import { NewAppointmentPage } from "./appointments/NewAppointmentPage";
import { PatientsPage } from "./patients/PatientsPage";
import { RequestPage } from "./requests/RequestPage";
import { RequestsPage } from "./requests/RequestsPage";

/** A new appointment id is a new page: no dialog, link or action error carries over from the last one. */
function AppointmentPageById() {
  const { id } = useParams<{ id: string }>();
  return createElement(AppointmentPage, { key: id });
}

/** Likewise a new request id: no dialog or refusal carries over from the last request. */
function RequestPageById() {
  const { id } = useParams<{ id: string }>();
  return createElement(RequestPage, { key: id });
}

/** Dental clinic plugin. */
export const dentalPlugin: DesktopPlugin = {
  id: "dental",
  labelKey: "nav.dental.group",
  nav: [
    { to: "/dental", labelKey: "nav.dental.appointments", permission: "dental.appointments.read", end: true },
    { to: "/dental/requests", labelKey: "nav.dental.requests", permission: "dental.bookings.read" },
    { to: "/dental/patients", labelKey: "nav.dental.patients", permission: "dental.patients.read" },
  ],
  routes: [
    { path: "/dental", permission: "dental.appointments.read", element: createElement(DayPage) },
    { path: "/dental/appointments/new", permission: "dental.appointments.write", element: createElement(NewAppointmentPage) },
    { path: "/dental/appointments/:id", permission: "dental.appointments.read", element: createElement(AppointmentPageById) },
    { path: "/dental/requests", permission: "dental.bookings.read", element: createElement(RequestsPage) },
    { path: "/dental/requests/:id", permission: "dental.bookings.read", element: createElement(RequestPageById) },
    { path: "/dental/patients", permission: "dental.patients.read", element: createElement(PatientsPage) },
  ],
};
