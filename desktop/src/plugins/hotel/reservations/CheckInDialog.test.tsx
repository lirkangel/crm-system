import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const apiClient = vi.hoisted(() => ({ marker: "api" }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  checkIn: vi.fn(),
  uploadIdScan: vi.fn(),
  listRooms: vi.fn(),
  listRoomTypes: vi.fn(),
  getReservation: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { PreArrivalGuestView, ReservationView } from "../types";
import { CheckInDialog } from "./CheckInDialog";

const RES: ReservationView = {
  id: "r1",
  code: "RSV-001",
  guestId: "g1",
  guestName: "Nguyen Van A",
  roomId: "rm1",
  roomNumber: "101",
  checkIn: "2026-11-29",
  checkOut: "2026-12-02",
  nights: 3,
  adults: 2,
  status: "CONFIRMED",
  nightlyRateGrossVnd: 1000000,
  totalGrossVnd: 3000000,
  notes: null,
  createdAt: "2026-11-01T00:00:00Z",
  cancelledAt: null,
  source: "PHONE",
  otaChannel: null,
  otaReference: null,
  checkedInAt: null,
  checkedOutAt: null,
  version: 1,
};

const PA: PreArrivalGuestView = {
  id: "pa1",
  idType: "CCCD",
  idNumber: "099988877766",
  fullName: "Le Van C",
  dateOfBirth: "1985-01-02",
  nationality: "VN",
  address: "Da Nang",
  visaNumber: null,
  entryDate: null,
  idScanId: "scan-pa",
  editedFields: [],
  consentAt: "2026-11-28T01:00:00Z",
  submittedAt: "2026-11-28T01:00:00Z",
};

const ROOMS = [
  { id: "rm1", number: "101", roomTypeId: "t1", floor: 1, inService: true, version: 1 },
  { id: "rm2", number: "102", roomTypeId: "t1", floor: 1, inService: true, version: 1 },
  { id: "rm3", number: "103", roomTypeId: "t1", floor: 1, inService: false, version: 1 },
  { id: "rm4", number: "201", roomTypeId: "t2", floor: 2, inService: true, version: 1 },
];

const ROOM_TYPE = {
  id: "t1",
  code: "DLX",
  nameI18n: { vi: "Phòng đôi" },
  maxGuests: 3,
  nightlyRateGrossVnd: 1000000,
  active: true,
  version: 1,
};

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

let lastClient: QueryClient;

function renderDialog(props: Partial<React.ComponentProps<typeof CheckInDialog>> = {}) {
  const onDone = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  lastClient = qc;
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <CheckInDialog reservation={RES} onDone={onDone} {...props} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { onDone };
}

const block = (n: number) => screen.getByRole("group", { name: `Khách ${n}` });

async function fillBlock(u: ReturnType<typeof userEvent.setup>, n: number, number: string, name: string) {
  const b = within(block(n));
  await u.type(b.getByLabelText("Số giấy tờ"), number);
  await u.type(b.getByLabelText("Họ và tên"), name);
  await u.type(b.getByLabelText("Ngày sinh"), "1990-05-06");
  await u.clear(b.getByLabelText("Quốc tịch (2 chữ cái)"));
  await u.type(b.getByLabelText("Quốc tịch (2 chữ cái)"), "FR");
}

describe("CheckInDialog", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(hotel.listRooms).mockResolvedValue(ROOMS);
    vi.mocked(hotel.listRoomTypes).mockResolvedValue([ROOM_TYPE]);
    user(["hotel.stays.checkin", "hotel.rooms.read"]);
  });

  it("one_identity_block_per_adult", async () => {
    renderDialog();
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(block(1)).toBeInTheDocument();
    expect(block(2)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Khách 3" })).not.toBeInTheDocument();
  });

  it("scan_upload_prefills_fields", async () => {
    vi.mocked(hotel.uploadIdScan).mockResolvedValue({
      scanId: "scan1",
      fields: {
        idType: "CCCD",
        idNumber: "012345678901",
        fullName: "Tran Thi B",
        dateOfBirth: "1990-05-06",
        nationality: "VN",
        address: "Hanoi",
        sex: "F",
        issueDate: "2021-01-01",
      },
    });
    const u = userEvent.setup();
    renderDialog();
    const b = within(await screen.findByRole("group", { name: "Khách 1" }));
    const file = new File(["img"], "cccd.jpg", { type: "image/jpeg" });
    const input = b.getByLabelText("Quét ảnh CCCD") as HTMLInputElement;
    expect(input.accept).toBe("image/*");
    await u.upload(input, file);
    await waitFor(() => expect(b.getByLabelText("Số giấy tờ")).toHaveValue("012345678901"));
    expect(hotel.uploadIdScan).toHaveBeenCalledWith(apiClient, "r1", file);
    expect(b.getByLabelText("Họ và tên")).toHaveValue("Tran Thi B");
    expect(b.getByLabelText("Ngày sinh")).toHaveValue("1990-05-06");
    expect(b.getByLabelText("Quốc tịch (2 chữ cái)")).toHaveValue("VN");
    expect(b.getByLabelText("Địa chỉ")).toHaveValue("Hanoi");
    // The second block is untouched.
    expect(within(block(2)).getByLabelText("Số giấy tờ")).toHaveValue("");
  });

  it("pre_arrival_prefill_fills_first_empty_block", async () => {
    renderDialog({ submissions: [PA], initialSubmissionId: "pa1" });
    const first = within(await screen.findByRole("group", { name: "Khách 1" }));
    expect(first.getByLabelText("Số giấy tờ")).toHaveValue("099988877766");
    expect(first.getByLabelText("Họ và tên")).toHaveValue("Le Van C");
    expect(within(block(2)).getByLabelText("Số giấy tờ")).toHaveValue("");
  });

  it("submit_sends_check_in_request", async () => {
    vi.mocked(hotel.checkIn).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    const u = userEvent.setup();
    const { onDone } = renderDialog({ submissions: [PA], initialSubmissionId: "pa1" });
    await screen.findByRole("group", { name: "Khách 1" });
    await fillBlock(u, 2, "P1234567", "Jean Dupont");
    // Optional room change: only in-service rooms of the booked room type are offered.
    const select = await screen.findByLabelText("Đổi phòng");
    const options = within(select).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Giữ phòng 101", "102"]);
    await u.selectOptions(select, "rm2");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));

    await waitFor(() => expect(hotel.checkIn).toHaveBeenCalledTimes(1));
    expect(hotel.checkIn).toHaveBeenCalledWith(apiClient, "r1", {
      adults: [
        {
          idType: "CCCD",
          idNumber: "099988877766",
          fullName: "Le Van C",
          dateOfBirth: "1985-01-02",
          nationality: "VN",
          address: "Da Nang",
          visaNumber: null,
          entryDate: null,
          idScanId: "scan-pa",
        },
        {
          idType: "CCCD",
          idNumber: "P1234567",
          fullName: "Jean Dupont",
          dateOfBirth: "1990-05-06",
          nationality: "FR",
          address: null,
          visaNumber: null,
          entryDate: null,
          idScanId: null,
        },
      ],
      roomId: "rm2",
    });
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith("Đã nhận phòng");
  });

  it("vietnamese_without_address_is_rejected_locally", async () => {
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    await fillBlock(u, 1, "A1", "One");
    await fillBlock(u, 2, "A2", "Two");
    await u.clear(within(block(2)).getByLabelText("Quốc tịch (2 chữ cái)"));
    await u.type(within(block(2)).getByLabelText("Quốc tịch (2 chữ cái)"), "VN");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    expect(within(block(2)).getByText("Công dân Việt Nam cần có địa chỉ")).toBeInTheDocument();
    expect(hotel.checkIn).not.toHaveBeenCalled();
  });

  it("server_field_error_shown_on_field", async () => {
    vi.mocked(hotel.checkIn).mockRejectedValue(
      new ApiError(400, "VALIDATION", "bad", null, "idNumber too long", "adults[1].idNumber"),
    );
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    await fillBlock(u, 1, "A1", "One");
    await fillBlock(u, 2, "A2", "Two");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    expect(await within(block(2)).findByText("idNumber too long")).toBeInTheDocument();
    expect(within(block(1)).queryByText("idNumber too long")).not.toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("server_refusal_without_field_shows_banner", async () => {
    vi.mocked(hotel.checkIn).mockRejectedValue(
      new ApiError(409, "HOTEL_NOT_CHECKIN_DAY", "x", null, "Check-in is possible from 2026-11-30"),
    );
    const u = userEvent.setup();
    const { onDone } = renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    await fillBlock(u, 1, "A1", "One");
    await fillBlock(u, 2, "A2", "Two");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chưa đến hoặc đã quá ngày nhận phòng");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("two_submissions_fill_two_blocks_with_their_scans", async () => {
    vi.mocked(hotel.checkIn).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    const PB: PreArrivalGuestView = {
      ...PA,
      id: "pa2",
      idNumber: "055566677788",
      fullName: "Pham Thi D",
      idScanId: "scan-pb",
    };
    const u = userEvent.setup();
    renderDialog({ submissions: [PA, PB], initialSubmissionId: "pa2" });
    // The chosen submission is in the first empty block; the other is offered to block 2 only.
    const first = within(await screen.findByRole("group", { name: "Khách 1" }));
    expect(first.getByLabelText("Họ và tên")).toHaveValue("Pham Thi D");
    const pick = within(block(2)).getByLabelText("Điền từ thông tin khách gửi");
    expect(within(pick).getAllByRole("option").map((o) => o.textContent)).toEqual(["", "Le Van C"]);
    await u.selectOptions(pick, "pa1");
    expect(within(block(2)).getByLabelText("Họ và tên")).toHaveValue("Le Van C");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    await waitFor(() => expect(hotel.checkIn).toHaveBeenCalled());
    const body = vi.mocked(hotel.checkIn).mock.calls[0]![2];
    expect(body.adults.map((a) => [a.fullName, a.idScanId])).toEqual([
      ["Pham Thi D", "scan-pb"],
      ["Le Van C", "scan-pa"],
    ]);
  });

  it("identity_data_is_not_kept_in_the_mutation_cache", async () => {
    vi.mocked(hotel.checkIn).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    vi.mocked(hotel.uploadIdScan).mockResolvedValue({
      scanId: "s",
      fields: { idType: "CCCD", idNumber: "1", fullName: "X", dateOfBirth: "1990-01-01", nationality: "VN", address: "A", sex: null, issueDate: null },
    });
    const u = userEvent.setup();
    renderDialog({ submissions: [PA], initialSubmissionId: "pa1" });
    await u.upload(within(await screen.findByRole("group", { name: "Khách 2" })).getByLabelText("Quét ảnh CCCD"), new File(["i"], "a.jpg", { type: "image/jpeg" }));
    await waitFor(() => expect(within(block(2)).getByLabelText("Họ và tên")).toHaveValue("X"));
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    await waitFor(() => expect(hotel.checkIn).toHaveBeenCalled());
    // Once the dialog is gone (the page unmounts it on done) nothing of it stays cached.
    cleanup();
    await waitFor(() => expect(lastClient.getMutationCache().getAll()).toHaveLength(0));
  });

  it("late_scan_keeps_what_was_typed_meanwhile_and_blocks_submit", async () => {
    let resolve!: (v: Awaited<ReturnType<typeof hotel.uploadIdScan>>) => void;
    vi.mocked(hotel.uploadIdScan).mockReturnValue(new Promise((r) => (resolve = r)));
    const u = userEvent.setup();
    renderDialog();
    const b = within(await screen.findByRole("group", { name: "Khách 1" }));
    await u.upload(b.getByLabelText("Quét ảnh CCCD"), new File(["i"], "a.jpg", { type: "image/jpeg" }));
    await u.type(b.getByLabelText("Địa chỉ"), "Typed meanwhile");
    expect(screen.getByRole("button", { name: "Nhận phòng" })).toBeDisabled();
    resolve({
      scanId: "s",
      fields: { idType: "CCCD", idNumber: "9", fullName: "Scanned", dateOfBirth: "1990-01-01", nationality: "VN", address: null, sex: null, issueDate: null },
    });
    await waitFor(() => expect(b.getByLabelText("Họ và tên")).toHaveValue("Scanned"));
    expect(b.getByLabelText("Địa chỉ")).toHaveValue("Typed meanwhile");
    expect(screen.getByRole("button", { name: "Nhận phòng" })).toBeEnabled();
  });

  it("cccd_scan_clears_foreigner_fields_and_photo_can_be_removed", async () => {
    vi.mocked(hotel.uploadIdScan).mockResolvedValue({
      scanId: "s",
      fields: { idType: "CCCD", idNumber: "9", fullName: "Scanned", dateOfBirth: "1990-01-01", nationality: "VN", address: "A", sex: null, issueDate: null },
    });
    const u = userEvent.setup();
    renderDialog();
    const b = within(await screen.findByRole("group", { name: "Khách 1" }));
    await u.type(b.getByLabelText("Số thị thực"), "V123");
    await u.upload(b.getByLabelText("Quét ảnh CCCD"), new File(["i"], "a.jpg", { type: "image/jpeg" }));
    await waitFor(() => expect(b.getByLabelText("Họ và tên")).toHaveValue("Scanned"));
    expect(b.getByLabelText("Số thị thực")).toHaveValue("");
    await u.click(b.getByRole("button", { name: "Bỏ ảnh" }));
    expect(b.queryByRole("button", { name: "Bỏ ảnh" })).not.toBeInTheDocument();
  });

  it("future_entry_date_is_rejected_locally", async () => {
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    await fillBlock(u, 1, "A1", "One");
    await fillBlock(u, 2, "A2", "Two");
    await u.type(within(block(1)).getByLabelText("Ngày nhập cảnh"), "2999-01-01");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    expect(within(block(1)).getByText("Ngày nhập cảnh không được ở tương lai")).toBeInTheDocument();
    expect(hotel.checkIn).not.toHaveBeenCalled();
  });

  it("server_field_message_is_shown_on_the_field", async () => {
    vi.mocked(hotel.checkIn).mockRejectedValue(
      new ApiError(400, "VALIDATION_ERROR", "bad", null, "Request validation failed", "adults[0].fullName", [
        { field: "adults[0].fullName", message: "size must be between 0 and 200" },
      ]),
    );
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    await fillBlock(u, 1, "A1", "One");
    await fillBlock(u, 2, "A2", "Two");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    expect(await within(block(1)).findByText("size must be between 0 and 200")).toBeInTheDocument();
  });

  it("room_change_hidden_and_not_fetched_without_rooms_read", async () => {
    user(["hotel.stays.checkin"]);
    renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    expect(hotel.listRooms).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Đổi phòng")).not.toBeInTheDocument();
  });

  it("rooms_read_failure_is_shown", async () => {
    vi.mocked(hotel.listRooms).mockRejectedValue(new ApiError(500, null, "boom"));
    renderDialog();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("guests_can_be_added_up_to_capacity_and_removed_down_to_one", async () => {
    vi.mocked(hotel.checkIn).mockResolvedValue({ ...RES, status: "CHECKED_IN" });
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 2" });

    await u.click(await screen.findByRole("button", { name: "Thêm khách" }));
    expect(block(3)).toBeInTheDocument();
    expect(screen.getByText("Đặt cho 2 người lớn, nhận phòng 3 người.")).toBeInTheDocument();
    // The room type takes 3: no fourth.
    expect(screen.queryByRole("button", { name: "Thêm khách" })).not.toBeInTheDocument();

    await u.click(screen.getByRole("button", { name: "Bớt khách 3" }));
    await u.click(screen.getByRole("button", { name: "Bớt khách 2" }));
    expect(screen.queryByRole("group", { name: "Khách 2" })).not.toBeInTheDocument();
    // The last guest can't be removed.
    expect(screen.queryByRole("button", { name: /Bớt khách/ })).not.toBeInTheDocument();

    await fillBlock(u, 1, "A1", "Only One");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    await waitFor(() => expect(hotel.checkIn).toHaveBeenCalled());
    expect(vi.mocked(hotel.checkIn).mock.calls[0]![2].adults.map((a) => a.fullName)).toEqual(["Only One"]);
  });

  it("removing_a_guest_keeps_the_others_data", async () => {
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 2" });
    await fillBlock(u, 1, "A1", "One");
    await fillBlock(u, 2, "A2", "Two");
    await u.click(screen.getByRole("button", { name: "Bớt khách 1" }));
    expect(within(block(1)).getByLabelText("Họ và tên")).toHaveValue("Two");
    expect(screen.queryByRole("group", { name: "Khách 2" })).not.toBeInTheDocument();
  });

  it("without_room_types_guests_can_still_be_added", async () => {
    user(["hotel.stays.checkin"]);
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 2" });
    expect(hotel.listRoomTypes).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Thêm khách" }));
    await u.click(screen.getByRole("button", { name: "Thêm khách" }));
    expect(block(4)).toBeInTheDocument();
  });

  it("clearing_a_submission_clears_what_it_filled", async () => {
    const u = userEvent.setup();
    renderDialog({ submissions: [PA] });
    await screen.findByRole("group", { name: "Khách 1" });
    const pick = within(block(1)).getByLabelText("Điền từ thông tin khách gửi");
    await u.selectOptions(pick, "pa1");
    expect(within(block(1)).getByLabelText("Họ và tên")).toHaveValue("Le Van C");
    expect(within(block(1)).getByText("Đã đính kèm ảnh giấy tờ")).toBeInTheDocument();

    await u.selectOptions(pick, "");
    expect(within(block(1)).getByLabelText("Họ và tên")).toHaveValue("");
    expect(within(block(1)).getByLabelText("Số giấy tờ")).toHaveValue("");
    expect(within(block(1)).queryByText("Đã đính kèm ảnh giấy tờ")).not.toBeInTheDocument();
  });

  it("escape_with_typed_data_asks_before_discarding", async () => {
    const u = userEvent.setup();
    const { onDone } = renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    await u.type(within(block(1)).getByLabelText("Họ và tên"), "Typed");

    await u.keyboard("{Escape}");
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByText("Thông tin giấy tờ đã nhập sẽ bị mất. Đóng mà không nhận phòng?")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Tiếp tục nhập" }));
    expect(within(block(1)).getByLabelText("Họ và tên")).toHaveValue("Typed");

    await u.click(screen.getByRole("button", { name: "Hủy" }));
    expect(onDone).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Bỏ thông tin và đóng" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("escape_on_an_empty_form_closes_at_once", async () => {
    const u = userEvent.setup();
    const { onDone } = renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    await u.keyboard("{Escape}");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("a_click_outside_does_not_close", async () => {
    const { onDone } = renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("stale_status_refusal_reloads_the_reservation", async () => {
    vi.mocked(hotel.checkIn).mockRejectedValue(new ApiError(409, "HOTEL_INVALID_STATE", "x"));
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 2" });
    const invalidate = vi.spyOn(lastClient, "invalidateQueries");
    await fillBlock(u, 1, "A1", "One");
    await fillBlock(u, 2, "A2", "Two");
    await u.click(screen.getByRole("button", { name: "Nhận phòng" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Trạng thái hiện tại của đặt phòng");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["hotel", "reservation", "r1"] });
  });

  it("an_oversized_scan_is_refused_before_upload", async () => {
    const u = userEvent.setup();
    renderDialog();
    await screen.findByRole("group", { name: "Khách 1" });
    const big = new File(["x"], "cccd.jpg", { type: "image/jpeg" });
    Object.defineProperty(big, "size", { value: 10 * 1024 * 1024 + 1 });
    await u.upload(within(block(1)).getByLabelText("Quét ảnh CCCD"), big);
    expect(await within(block(1)).findByRole("alert")).toHaveTextContent("Tệp quá lớn. Ảnh phải nhỏ hơn 10 MB.");
    expect(hotel.uploadIdScan).not.toHaveBeenCalled();
  });
});

