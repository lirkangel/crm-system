import { createElement } from "react";

import type { DesktopPlugin } from "@/plugins/types";
import { GuestsPage } from "./guests/GuestsPage";
import { RoomsPage } from "./rooms/RoomsPage";

/** Hotel front-desk plugin. */
export const hotelPlugin: DesktopPlugin = {
  id: "hotel",
  nav: [
    { to: "/hotel/rooms", labelKey: "nav.hotel.rooms", permission: "hotel.rooms.read" },
    { to: "/hotel/guests", labelKey: "nav.hotel.guests", permission: "hotel.guests.read" },
  ],
  routes: [
    { path: "/hotel/rooms", permission: "hotel.rooms.read", element: createElement(RoomsPage) },
    { path: "/hotel/guests", permission: "hotel.guests.read", element: createElement(GuestsPage) },
  ],
};
