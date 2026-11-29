# claude.ai/design prompts — Hotel front desk (desktop)

Paste the **Design Brief** block first in a new claude.ai/design conversation,
then paste one **screen prompt** at a time. Each prompt is self-contained apart
from the brief. The generated components should be **presentational**: all
user-facing text and data come in as props (the app translates i18n keys and
fetches data), so Claude wires them to the existing hooks locally.

## 1. Design Brief (paste first)

```
Design Brief — hotel front desk for an on-premise hotel PMS.

Product: desktop app (Tauri window, designed for 1280×800 and it must still
work at 1024×768; no mobile layout) used by front-desk receptionists in small
and mid-size hotels in Vietnam, all day, often under time pressure with a guest
standing at the desk. Enterprise software feel: calm, professional,
dense-but-breathable. No gradients, no marketing fluff, no illustrations.

Language: Vietnamese-first UI with a VI/EN toggle. Labels, buttons and
Vietnamese diacritics (ă â đ ê ô ơ ư and tone marks) must never clip; plan for
labels of ~25 characters and for English strings ~30% shorter or longer.
Pass every string in as a prop; do not hardcode copy beyond sensible defaults.

Formats: dates DD/MM/YYYY, date-time "DD/MM/YYYY HH:mm", money in whole VND
with dot separators and a suffix: 1.000.000 ₫ (never decimals, never a prefix).

Tech: React 18 + TypeScript functional components, Tailwind CSS v4, shadcn/ui
(style new-york, base color neutral, CSS variables), icons from lucide-react.
Use shadcn primitives (Card, Button, Badge, Tabs, Table, Dialog, Input, Label,
Select, Separator, Alert, Skeleton). Light and dark mode through the CSS
variables (bg-background, text-foreground, text-muted-foreground, border,
destructive). No hardcoded hex colors.

Cross-cutting rules:
- Status badges: CONFIRMED (neutral/blue), CHECKED_IN (green), CHECKED_OUT
  (muted grey), CANCELLED (destructive, muted). Always text plus color, never
  color alone.
- Permission-gated actions are HIDDEN (not disabled) when the user lacks the
  permission; the layout must still look intentional without them.
- Every data region has four states: loading (role="status" skeleton or text),
  empty (one calm sentence), error (an Alert with a Reload button), loaded.
- Keyboard-friendly: visible focus rings, real labels tied to inputs, dialogs
  trap focus, Enter submits forms.
- Output single presentational components with typed props and a small mock
  data file so they can be previewed; no routing, no API calls, no global state.
```

## 2. Front desk board

```
Design the **Front desk board**, the home screen of the hotel module.

Layout:
- Page title "Quầy lễ tân" top-left; a primary button "Đặt phòng mới" top-right
  (shown only if canCreate is true).
- Below, shadcn Tabs with three tabs: "Đến hôm nay" (arrivals), "Đang lưu trú"
  (in-house), "Sắp trả phòng" (departures). Right-aligned on the same row: a
  labelled date input "Ngày" (type=date, w-44), shown on arrivals and
  departures, hidden on in-house. Default is today.
- Each tab shows a table (with an accessible caption equal to the tab name).
  Columns: Mã đặt phòng (code, link-style), Khách, Phòng, Nhận phòng – Trả
  phòng (DD/MM/YYYY – DD/MM/YYYY and "N đêm"), Số khách (adults), Trạng thái
  (status badge), and a flags cell. Clicking a row (or its code) opens the
  reservation detail.
- Flags, as small outline badges: "Đến muộn" (late: arrival not yet checked in
  past expected time), "Quá hạn" (overdue: should have checked out; destructive
  tone), and "Đã khai báo trước (2)" (pre-arrival: N adults filled the online
  check-in link; informational tone with a lucide icon such as FileCheck).

Props (use this shape):
interface FrontDeskBoardProps {
  title: string; newReservationLabel: string; dateLabel: string;
  tabs: { kind: "arrivals" | "in-house" | "departures"; label: string }[];
  activeKind: "arrivals" | "in-house" | "departures";
  date: string; // YYYY-MM-DD
  canCreate: boolean;
  state: "loading" | "error" | "ready";
  errorMessage?: string;
  rows: {
    id: string; code: string; guestName: string; roomNumber: string;
    checkIn: string; checkOut: string; nights: number; adults: number;
    status: "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
    statusLabel: string; flags: { label: string; tone: "warning" | "danger" | "info" }[];
  }[];
  emptyText: string; // e.g. "Không có đặt phòng nào."
  onTabChange(kind): void; onDateChange(value: string): void;
  onOpen(id: string): void; onNew(): void; onReload(): void;
}

States to show in the mock gallery: loading; empty (arrivals on a quiet day);
error ("Không tải được dữ liệu" + Tải lại); loaded with the data below; one
variant with canCreate=false (no "Đặt phòng mới" button).

Mock data (arrivals, 29/11/2026):
- HT-20261129-014, Nguyễn Thị Hồng Nhung, phòng 305, 29/11/2026 – 02/12/2026,
  3 đêm, 2 khách, CONFIRMED, flag "Đã khai báo trước (2)"
- HT-20261129-017, Trần Quốc Bảo, phòng 118, 29/11/2026 – 30/11/2026, 1 đêm,
  1 khách, CONFIRMED, flag "Đến muộn"
- HT-20261128-009, Lê Phạm Minh Châu, phòng 402, 28/11/2026 – 01/12/2026,
  3 đêm, 3 khách, CHECKED_IN
- HT-20261125-003, Đặng Văn Tuấn, phòng 210, 25/11/2026 – 29/11/2026, 4 đêm,
  2 khách, CHECKED_IN, flag "Quá hạn" (shown on the departures tab)
Design for up to ~40 rows per tab; keep rows compact (about 44px).
```

## 3. Reservation detail (with folio)

```
Design the **Reservation detail** screen, including the guest folio. This is
the busiest screen of the module: a receptionist checks guests in and out and
takes payments here.

Layout (single scrolling page, max-w-5xl, 1024px must not scroll sideways):
1. Back link "Quầy lễ tân" (lucide ChevronLeft).
2. Header: reservation code as H1, status badge next to it, and the action
   buttons on the right: "Nhận phòng" (primary, CONFIRMED only), "Hủy đặt
   phòng" (destructive outline, CONFIRMED only), "Hoàn tác nhận phòng"
   (outline, CHECKED_IN, same-day undo), "Trả phòng" (primary, CHECKED_IN).
   Each action is hidden unless the matching permission flag is true.
3. Summary grid (2–3 columns of label/value pairs): Khách, Phòng, Lưu trú
   ("29/11/2026 – 02/12/2026 (3 đêm)"), Số người lớn, Giá phòng/đêm, Tổng tiền
   phòng, Nguồn đặt (Khách vãng lai / Điện thoại / OTA + kênh, e.g. "OTA ·
   Booking.com"), Mã tham chiếu OTA (only for OTA), Ngày tạo, Ghi chú.
4. Section "Khách lưu trú" (only if canReadStays and status is CHECKED_IN or
   CHECKED_OUT): one card per adult with loại giấy tờ (CCCD / Hộ chiếu /
   Khác), số giấy tờ, họ tên, ngày sinh, quốc tịch, địa chỉ, and for foreign
   guests số thị thực and ngày nhập cảnh. Each card has "Sửa thông tin" (opens
   an inline edit form, only while CHECKED_IN and canCheckIn) and a "Xem ảnh
   giấy tờ" control that reveals the ID photo (lucide ImageIcon); ID numbers
   are personal data, so show the number partly masked until revealed.
5. Section "Check-in trực tuyến" (only CONFIRMED and canReadStays): shows
   "Chưa có liên kết" or "Liên kết đang hoạt động · tạo lúc … · hết hạn …".
   Buttons: "Tạo liên kết mới", and when a link exists "Thu hồi". A freshly
   created link is shown once in a read-only input with "Sao chép" and "Ẩn"
   (the server cannot show it again; add a hint "Tạo liên kết mới sẽ vô hiệu
   liên kết cũ"). Below, "Khách đã khai báo trước": one row per submission
   with name, ID type + number, ngày sinh · quốc tịch, optional visa/entry,
   "Gửi lúc …", an "Đã chỉnh sửa: …" note when the guest edited fields, and a
   "Dùng để nhận phòng" button (opens the Check-in dialog prefilled). Empty
   text: "Chưa có khách nào khai báo."
6. Section "Hóa đơn phòng (Folio)" (only if canReadFolio):
   - Totals strip of four figures: Tiền phòng, Phát sinh, Đã thanh toán, Còn
     lại. The balance figure is prominent; when the balance is not zero it is
     visually emphasised (destructive/amber tone plus the text "Còn nợ"), at
     zero it is calm ("Đã thanh toán đủ").
   - "Khoản phát sinh" table: Mô tả, Số tiền, and a "Hủy khoản" button per
     row (needs canCharge); header button "Thêm khoản phát sinh". Voided rows
     are struck through with "Đã hủy: <lý do>". Empty text: "Chưa có khoản
     phát sinh."
   - "Thanh toán" table: Phương thức (Tiền mặt, Thẻ, Chuyển khoản, OTA trả
     trước), Tham chiếu, Số tiền, "Hủy khoản" (needs canPay); header button
     "Thêm thanh toán". Same voided style. Empty text: "Chưa có thanh toán."
   - Rule shown to the user: Check-out is only possible at zero balance. When
     status is CHECKED_IN and the balance is not zero, the "Trả phòng" button
     is replaced by an inline notice "Còn nợ 1.350.000 ₫ — cần thanh toán đủ
     trước khi trả phòng." There is no print button (not supported yet).

States to show: loading (skeleton header), not found ("Không tìm thấy đặt
phòng." with back link), error (Alert + Tải lại), plus one full variant per
status: CONFIRMED, CHECKED_IN with non-zero balance, CHECKED_IN with zero
balance, CHECKED_OUT, CANCELLED (no actions, muted header). Also one variant
for a user with only read permission (no action buttons, no folio, no stay
guests).

Mock data:
- HT-20261129-014 · Nguyễn Thị Hồng Nhung · phòng 305 (Deluxe Double) ·
  29/11/2026 – 02/12/2026 (3 đêm) · 2 người lớn · 1.200.000 ₫/đêm · tổng
  3.600.000 ₫ · nguồn OTA · Booking.com · tham chiếu 4821937560 · ghi chú
  "Đến sau 22:00, cần giường phụ".
- Stay guests: CCCD 079185012345, NGUYỄN THỊ HỒNG NHUNG, 14/03/1985, Việt Nam,
  "12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh"; Hộ chiếu C1234567, TRAN MINH ANH,
  02/09/1990, Hoa Kỳ, visa DN-20261120-77, nhập cảnh 27/11/2026.
- Folio: tiền phòng 3.600.000 ₫; phát sinh: Minibar 2 chai nước 90.000 ₫,
  Giặt ủi 150.000 ₫, Giường phụ 300.000 ₫ (đã hủy, "Khách đổi ý");
  thanh toán: OTA trả trước 2.400.000 ₫ (tham chiếu BK-2210), Tiền mặt
  1.000.000 ₫ → còn lại 350.000 ₫ (non-zero balance demo).
```

## 4. Check-in dialog

```
Design the **Check-in dialog** opened from the reservation detail. A
receptionist checks in a CONFIRMED reservation by recording one identity per
adult, optionally scanning the CCCD, and optionally moving the guest to another
room of the same type.

Dialog: shadcn Dialog, sm:max-w-2xl, max-h-[90vh] with internal scroll, sticky
footer. Title "Nhận phòng"; description "Đặt phòng HT-20261129-014 · phòng 305".

Body: one fieldset (card) per adult, legend "Khách 1", "Khách 2", … (the count
equals the reservation's adults, minimum 1). Each fieldset contains, top to
bottom:
- Optional select "Điền từ khai báo trực tuyến" listing submissions the guests
  made through the online check-in link (name + ID number). Shown only when
  submissions exist. Choosing one fills the block; a submission can serve only
  one block, so already-used ones are not offered again.
- Scan area: file input "Quét CCCD" (take or upload a photo of the card). While
  the server reads it: "Đang quét…" with a Loader2 spinner. On success the
  fields below are filled (the receptionist can still edit them) and the note
  "Đã đính kèm ảnh giấy tờ" with a "Xóa ảnh" link appears; on failure an
  inline error and the form stays editable.
- Fields in a 2-column grid: Loại giấy tờ (select: CCCD / Hộ chiếu / Khác),
  Số giấy tờ, Họ và tên, Ngày sinh (date), Quốc tịch (default "Việt Nam"),
  Địa chỉ, and, for foreign guests, Số thị thực and Ngày nhập cảnh (date).
  Each field has inline error text under it (destructive) with aria-invalid;
  the server can also return per-guest, per-field errors, so make errors
  addressable by guest index.
After the blocks, if the user may read rooms and swap targets exist (in-service
rooms of the same room type): a select "Đổi sang phòng khác" with the default
option "Giữ phòng 305". When there are no targets, hide it.

Footer: "Hủy" (outline) and "Nhận phòng" (primary; shows "Đang xử lý…" with
spinner and disables everything while submitting). A form-level Alert above the
body for errors that are not tied to one field (e.g. phòng đã có người, the
reservation changed in the meantime with a "Tải lại" button).

States to show: pristine with 2 adults; first adult prefilled from an online
submission and the second empty; scanning in progress; scan attached; field
errors on guest 2 ("Số giấy tờ không được để trống"); form-level error
("Đặt phòng đã được cập nhật bởi người khác. Vui lòng tải lại."); submitting;
foreign-guest variant showing visa and entry-date fields; a variant with the
room-swap select.

Mock data:
- Guest 1 (from online submission): CCCD 079185012345, Nguyễn Thị Hồng Nhung,
  14/03/1985, Việt Nam, "12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh".
- Guest 2 (foreign): Hộ chiếu C1234567, Tran Minh Anh, 02/09/1990, Hoa Kỳ,
  thị thực DN-20261120-77, nhập cảnh 27/11/2026.
- Swap targets for room 305: 307, 309 (Deluxe Double, in service).
```
