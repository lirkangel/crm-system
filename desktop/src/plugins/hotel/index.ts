import { createElement } from "react";
import { useParams } from "react-router";

import type { DesktopPlugin } from "@/plugins/types";
import { FrontDeskPage } from "./frontdesk/FrontDeskPage";
import { GuestsPage } from "./guests/GuestsPage";
import { NewReservationPage } from "./reservations/NewReservationPage";
import { ReservationPage } from "./reservations/ReservationPage";
import { ReservationsPage } from "./reservations/ReservationsPage";
import { RoomsPage } from "./rooms/RoomsPage";

/** A new reservation id is a new page: no dialog, picked submission or form state carries over from the last one. */
function ReservationPageById() {
  const { id } = useParams<{ id: string }>();
  return createElement(ReservationPage, { key: id });
}

/** Hotel front-desk plugin. */
export const hotelPlugin: DesktopPlugin = {
  id: "hotel",
  labelKey: "nav.hotel.group",
  nav: [
    { to: "/hotel", labelKey: "nav.hotel.frontDesk", permission: "hotel.reservations.read", end: true },
    { to: "/hotel/reservations", labelKey: "nav.hotel.reservations", permission: "hotel.reservations.read" },
    { to: "/hotel/rooms", labelKey: "nav.hotel.rooms", permission: "hotel.rooms.read" },
    { to: "/hotel/guests", labelKey: "nav.hotel.guests", permission: "hotel.guests.read" },
  ],
  routes: [
    { path: "/hotel", permission: "hotel.reservations.read", element: createElement(FrontDeskPage) },
    { path: "/hotel/reservations", permission: "hotel.reservations.read", element: createElement(ReservationsPage) },
    { path: "/hotel/reservations/new", permission: "hotel.reservations.create", element: createElement(NewReservationPage) },
    { path: "/hotel/reservations/:id", permission: "hotel.reservations.read", element: createElement(ReservationPageById) },
    { path: "/hotel/rooms", permission: "hotel.rooms.read", element: createElement(RoomsPage) },
    { path: "/hotel/guests", permission: "hotel.guests.read", element: createElement(GuestsPage) },
  ],
};
