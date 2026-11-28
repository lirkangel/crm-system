import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "@/i18n";
import App from "@/App";
import { resetVisitToken } from "@/api/visit";

const BASE = "/api/v1/plugins/dental/public/booking";

const slots = {
  slotMinutes: 30,
  noticeVersion: "booking-2026-11",
  clinicName: "Nha khoa Nụ Cười",
  days: [
    { date: "2026-12-01", slots: ["08:00", "08:30"] },
    { date: "2026-12-02", slots: ["09:00"] },
  ],
};

function ok(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: true, code: "SUCCESS", message: "success", data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code, title: code }), {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
type Handler = (init?: RequestInit) => Response | Promise<Response>;
function serve(routes: { slots?: Handler; post?: Handler }) {
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    if (u === BASE + "/slots" && method === "GET" && routes.slots) return routes.slots(init);
    if (u === BASE + "/requests" && method === "POST" && routes.post) return routes.post(init);
    throw new Error("unexpected " + method + " " + u);
  });
}
const posts = () => fetchMock.mock.calls.filter(([url]) => String(url) === BASE + "/requests");
const sent = () => JSON.parse(posts()[0][1].body as string);

const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o) as string;

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  resetVisitToken();
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("location", {
    hash: "",
    pathname: "/dat-lich",
    search: "",
    hostname: "nhakhoa.mathisterben.org",
  });
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

async function pickTime(time = "08:30") {
  await userEvent.click(await screen.findByRole("button", { name: time }));
  await userEvent.click(screen.getByRole("button", { name: t("dental.next") }));
}

async function fillDetails(name = "Nguyễn Văn A") {
  await userEvent.type(await screen.findByLabelText(t("booking.fullName")), name);
  await userEvent.type(screen.getByLabelText(t("booking.phone")), "0912345678");
  await userEvent.type(screen.getByLabelText(t("booking.dob")), "1990-05-17");
  await userEvent.click(screen.getByRole("radio", { name: t("dental.reason.CHECKUP") }));
  await userEvent.click(screen.getByRole("checkbox", { name: t("booking.consent.label") }));
}

const submit = () => userEvent.click(screen.getByRole("button", { name: t("booking.submit") }));

describe("booking page", () => {
  it("App routes /dat-lich on dental host to booking", async () => {
    serve({ slots: () => ok(slots) });
    render(<App />);
    expect(await screen.findByRole("heading", { name: t("booking.pick.title") })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(slots.clinicName);
  });

  it("unavailable shows call clinic", async () => {
    serve({ slots: () => problem(404, "NOT_FOUND") });
    render(<App />);
    expect(await screen.findByText(t("booking.unavailable"))).toBeInTheDocument();
  });

  it("no free days asks the patient to call", async () => {
    serve({ slots: () => ok({ ...slots, days: [] }) });
    render(<App />);
    expect(await screen.findByText(t("booking.noSlots"))).toBeInTheDocument();
  });

  it("happy path shows reference and not-yet-confirmed", async () => {
    serve({ slots: () => ok(slots), post: () => ok({ reference: "DL-7K3P", startsAt: "2026-12-01T08:30:00+07:00" }, 201) });
    const { container } = render(<App />);
    await pickTime("08:30");
    await fillDetails();
    await userEvent.type(screen.getByLabelText(t("booking.note")), "Ê buốt");
    await submit();
    expect(await screen.findByText("DL-7K3P")).toBeInTheDocument();
    expect(screen.getByText(t("booking.booked.notConfirmed"))).toBeInTheDocument();
    expect(screen.getByText(/08:30/)).toBeInTheDocument();
    expect(sent()).toEqual({
      fullName: "Nguyễn Văn A",
      phone: "0912345678",
      dateOfBirth: "1990-05-17",
      reasonCode: "CHECKUP",
      note: "Ê buốt",
      startsAt: "2026-12-01T08:30:00+07:00",
      consent: true,
      noticeVersion: "booking-2026-11",
      website: "",
    });
    expect(container.textContent).not.toContain("Nguyễn Văn A");
    expect(container.textContent).not.toContain("0912345678");
  });

  it("slot taken returns to times keeping name", async () => {
    let n = 0;
    serve({
      slots: () => ok(n++ === 0 ? slots : { ...slots, days: [{ date: "2026-12-01", slots: ["08:00"] }] }),
      post: () => problem(409, "DENTAL_SLOT_TAKEN"),
    });
    render(<App />);
    await pickTime("08:30");
    await fillDetails("Trần Thị B");
    await submit();
    expect(await screen.findByText(t("booking.err.slotTaken"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "08:30" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "08:00" }));
    await userEvent.click(screen.getByRole("button", { name: t("dental.next") }));
    expect(await screen.findByLabelText(t("booking.fullName"))).toHaveValue("Trần Thị B");
  });

  it("notice changed reloads and stays on details", async () => {
    let n = 0;
    serve({
      slots: () => ok(n++ === 0 ? slots : { ...slots, noticeVersion: "booking-2026-12" }),
      post: (init) => (JSON.parse(init!.body as string).noticeVersion === "booking-2026-11" ? problem(409, "DENTAL_NOTICE_CHANGED") : ok({ reference: "DL-1", startsAt: "2026-12-01T08:30:00+07:00" }, 201)),
    });
    render(<App />);
    await pickTime("08:30");
    await fillDetails("Lê C");
    await submit();
    expect(await screen.findByText(t("booking.err.noticeChanged"))).toBeInTheDocument();
    expect(screen.getByLabelText(t("booking.fullName"))).toHaveValue("Lê C");
    await userEvent.click(screen.getByRole("checkbox", { name: t("booking.consent.label") }));
    await submit();
    await screen.findByText("DL-1");
    expect(JSON.parse(posts()[1][1].body as string).noticeVersion).toBe("booking-2026-12");
  });

  it("limit shows call clinic", async () => {
    serve({ slots: () => ok(slots), post: () => problem(429, "DENTAL_BOOKING_LIMIT") });
    render(<App />);
    await pickTime();
    await fillDetails();
    await submit();
    expect(await screen.findByText(t("booking.callClinic"))).toBeInTheDocument();
  });

  it("full shows call clinic", async () => {
    serve({ slots: () => ok(slots), post: () => problem(409, "DENTAL_BOOKING_FULL") });
    render(<App />);
    await pickTime();
    await fillDetails();
    await submit();
    expect(await screen.findByText(t("booking.callClinic"))).toBeInTheDocument();
  });

  it("honeypot is hidden from assistive tech", async () => {
    serve({ slots: () => ok(slots) });
    const { container } = render(<App />);
    await pickTime();
    await screen.findByLabelText(t("booking.fullName"));
    const trap = container.querySelector('input[name="hp_extra"]') as HTMLInputElement;
    expect(trap).not.toBeNull();
    expect(trap.getAttribute("tabindex")).toBe("-1");
    expect(trap.closest("[aria-hidden='true']")).not.toBeNull();
    expect(trap.getAttribute("autocomplete")).toBe("off");
    expect(container.querySelector('[name="website"], #website')).toBeNull();
    expect(container.textContent).not.toMatch(/website/i);
  });

  it("submit stays disabled until the form is valid", async () => {
    serve({ slots: () => ok(slots) });
    render(<App />);
    await pickTime();
    expect(await screen.findByRole("button", { name: t("booking.submit") })).toBeDisabled();
    await waitFor(() => expect(posts()).toHaveLength(0));
  });

  it("booked screen shows clinic time even when the echo is a UTC instant", async () => {
    serve({ slots: () => ok(slots), post: () => ok({ reference: "DL-9", startsAt: "2026-12-01T01:30:00Z" }, 201) });
    render(<App />);
    await pickTime("08:30");
    await fillDetails();
    await submit();
    await screen.findByText("DL-9");
    expect(screen.getByText(t("booking.details.chosen", { time: "08:30", date: "01/12/2026" }))).toBeInTheDocument();
  });

  it("refresh failure after slot taken still tells the patient why", async () => {
    let n = 0;
    serve({
      slots: () => (n++ === 0 ? ok(slots) : problem(500, "ERROR")),
      post: () => problem(409, "DENTAL_SLOT_TAKEN"),
    });
    render(<App />);
    await pickTime("08:30");
    await fillDetails();
    await submit();
    expect(await screen.findByText(t("booking.err.slotTaken"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("common.retry") })).toBeInTheDocument();
  });

  it("App also routes /dat-lich/ with a trailing slash", async () => {
    vi.stubGlobal("location", { hash: "", pathname: "/dat-lich/", search: "", hostname: "nhakhoa.mathisterben.org" });
    serve({ slots: () => ok(slots) });
    render(<App />);
    expect(await screen.findByRole("heading", { name: t("booking.pick.title") })).toBeInTheDocument();
  });

  it("no free days shows the clinic number as a tel link", async () => {
    serve({ slots: () => ok({ ...slots, days: [], clinicPhone: "0901 234 567" }) });
    render(<App />);
    const link = await screen.findByRole("link", { name: /0901 234 567/ });
    expect(link).toHaveAttribute("href", "tel:0901234567");
  });

  it("limit shows the clinic number when known and none when not", async () => {
    serve({ slots: () => ok({ ...slots, clinicPhone: "0901234567" }), post: () => problem(429, "DENTAL_BOOKING_LIMIT") });
    const first = render(<App />);
    await pickTime();
    await fillDetails();
    await submit();
    expect(await screen.findByRole("link", { name: /0901234567/ })).toHaveAttribute("href", "tel:0901234567");
    first.unmount();

    serve({ slots: () => ok({ ...slots, clinicPhone: null }), post: () => problem(409, "DENTAL_BOOKING_FULL") });
    render(<App />);
    await pickTime();
    await fillDetails();
    await submit();
    expect(await screen.findByText(t("booking.callClinic"))).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("unavailable keeps the generic text without a number", async () => {
    serve({ slots: () => problem(404, "NOT_FOUND") });
    render(<App />);
    expect(await screen.findByText(t("booking.unavailable"))).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("retry after a failed refresh returns to the pick screen with the message and no time chosen", async () => {
    let n = 0;
    serve({
      slots: () => (n++ === 1 ? problem(500, "ERROR") : ok(slots)),
      post: () => problem(409, "DENTAL_NOTICE_CHANGED"),
    });
    render(<App />);
    await pickTime("08:30");
    await fillDetails();
    await submit();
    await userEvent.click(await screen.findByRole("button", { name: t("common.retry") }));
    expect(await screen.findByRole("heading", { name: t("booking.pick.title") })).toBeInTheDocument();
    expect(screen.getAllByText(t("booking.err.noticeChanged")).length).toBeGreaterThan(0);
    for (const b of screen.getAllByRole("button", { name: /^\d\d:\d\d$/ })) {
      expect(b).toHaveAttribute("aria-pressed", "false");
    }
    expect(screen.getByRole("button", { name: t("dental.next") })).toBeDisabled();
  });

  it("a bare 429 is the retryable error, not the call-the-clinic screen", async () => {
    serve({ slots: () => ok(slots), post: () => problem(429, "RATE_LIMITED") });
    render(<App />);
    await pickTime();
    await fillDetails();
    await submit();
    expect(await screen.findByText(t("common.error"))).toBeInTheDocument();
    expect(screen.queryByText(t("booking.callClinic"))).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("booking.submit") })).toBeEnabled();
  });
});
