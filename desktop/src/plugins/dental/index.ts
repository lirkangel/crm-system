import { createElement } from "react";

import type { DesktopPlugin } from "@/plugins/types";
import { PatientsPage } from "./patients/PatientsPage";

/** Dental clinic plugin. */
export const dentalPlugin: DesktopPlugin = {
  id: "dental",
  labelKey: "nav.dental.group",
  nav: [{ to: "/dental/patients", labelKey: "nav.dental.patients", permission: "dental.patients.read" }],
  routes: [{ path: "/dental/patients", permission: "dental.patients.read", element: createElement(PatientsPage) }],
};
