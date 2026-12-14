import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";

import { useBackTarget } from "@/lib/navigation/backLink";
import i18n from "@/i18n";
import type { ReservationView } from "../types";
import { ReservationTable } from "./ReservationRows";

const RES = {
  id: "r1",
  code: "RSV-001",
  guestName: "Nguyen Van A",
  roomNumber: "101",
  checkIn: "2026-11-30",
  checkOut: "2026-12-02",
  adults: 2,
  status: "CONFIRMED",
} as ReservationView;

function Detail() {
  return <span data-testid="back">{useBackTarget("/fallback")}</span>;
}

describe("ReservationTable", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
  });

  it("opens a reservation with the current page as the back target", async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={["/hotel?d=1"]}>
          <Routes>
            <Route path="/hotel" element={<ReservationTable caption="c" rows={[{ reservation: RES }]} emptyText="none" />} />
            <Route path="/hotel/reservations/:id" element={<Detail />} />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>,
    );

    await userEvent.click(screen.getByText("RSV-001"));

    expect(screen.getByTestId("back")).toHaveTextContent("/hotel?d=1");
  });
});
