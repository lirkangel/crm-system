import { useState } from "react";
import { BookingApp } from "@/dental/booking/BookingApp";
import { DentalApp } from "@/dental/DentalApp";
import HotelApp from "@/HotelApp";
import { claimLink } from "@/lib/token";

const BOOKING_PATH = "/dat-lich";

/** `/dat-lich` with or without a trailing slash. */
const isBookingPath = (p: string) => p === BOOKING_PATH || p === BOOKING_PATH + "/";

/** Picks the flow from the link: `#d/<token>` is the dental pre-visit form, anything else the hotel check-in. */
export default function App() {
  const [link] = useState(() => claimLink(window.location));
  // A reload drops the fragment, so there is no link: the clinic's host still gets the dental "invalid" page.
  const dental = link ? link.kind === "dental" : window.location.hostname.startsWith("nhakhoa.");
  // The clinic's public booking page: only on the clinic host, and only when no personal link was claimed.
  if (!link && dental && isBookingPath(window.location.pathname)) return <BookingApp />;
  return dental ? <DentalApp /> : <HotelApp />;
}
