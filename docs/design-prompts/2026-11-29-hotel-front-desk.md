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
- Every data region has five states: loading (role="status" skeleton or text),
  empty (one calm sentence), error (an Alert with a Reload button, only when
  nothing was loaded yet), loaded, and stale: a background refresh failed
  after data was shown, so the data stays with a small amber banner above it
  ("Không làm mới được dữ liệu: <lý do> Đang hiển thị dữ liệu đã tải trước
  đó." + "Tải lại"); open dialogs stay open.
- "Today" on every desk screen is the hotel's business date: the
  Asia/Ho_Chi_Minh date of (now − 06:00), as on the server. At 01:00 on
  30/11 the desk is still on 29/11, so a walk-in books the night that is
  still running.
- Keyboard-friendly: visible focus rings, real labels tied to inputs, dialogs
  trap focus, Enter submits forms.
- Output single presentational components with typed props and a small mock
  data file so they can be previewed; no routing, no API calls, no global state.
```

## 2. Front desk board

```
Design the **Front desk board**, the home screen of the hotel module.

Layout:
- Page title "Lễ tân" top-left; a primary button "Đặt phòng mới" top-right
  (shown only if canCreate is true).
- Below, shadcn Tabs with three tabs: "Đến hôm nay" (arrivals), "Đang lưu trú"
  (in-house), "Trả phòng" (departures). Right-aligned on the same row: a
  labelled date input "Ngày" (type=date, w-44), shown on arrivals and
  departures, hidden on in-house. Default is the business date (see the
  brief); until the receptionist picks another date it follows the business
  date by itself, moving on at 06:00.
- Each tab shows a table (with an accessible caption equal to the tab name).
  Columns: Mã đặt phòng (code, link-style), Khách, Phòng, Nhận phòng – Trả
  phòng (DD/MM/YYYY – DD/MM/YYYY and "N đêm"), Số khách (adults), Trạng thái
  (status badge), and a flags cell. Clicking a row (or its code) opens the
  reservation detail.
- Flags, as small outline badges: "Đến muộn" (late: arrival not yet checked in
  past expected time), "Quá hạn trả phòng" (overdue: should have checked out;
  destructive tone), and "Đã khai báo online (2)" (pre-arrival: N adults filled
  the online check-in link; informational tone with a lucide icon such as
  FileCheck).

Props (use this shape):
interface FrontDeskBoardProps {
  title: string; newReservationLabel: string; dateLabel: string;
  tabs: { kind: "arrivals" | "in-house" | "departures"; label: string }[];
  activeKind: "arrivals" | "in-house" | "departures";
  date: string; // YYYY-MM-DD
  canCreate: boolean;
  state: "loading" | "error" | "ready" | "stale";
  errorMessage?: string;
  rows: {
    id: string; code: string; guestName: string; roomNumber: string;
    checkIn: string; checkOut: string; nights: number; adults: number;
    status: "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
    statusLabel: string; flags: { label: string; tone: "warning" | "danger" | "info" }[];
  }[];
  emptyText: string; // e.g. "Không có đặt phòng nào"
  onTabChange(kind): void; onDateChange(value: string): void;
  onOpen(id: string): void; onNew(): void; onReload(): void;
}

States to show in the mock gallery: loading; empty (arrivals on a quiet day);
error ("Không thể kết nối máy chủ. Hãy kiểm tra kết nối và thử lại." + Tải
lại); loaded with the data below; stale (the loaded rows with the amber
banner above them); one variant with canCreate=false (no "Đặt phòng mới"
button).

Mock data (arrivals, 29/11/2026):
- R-2026-000014, Nguyễn Thị Hồng Nhung, phòng 305, 29/11/2026 – 02/12/2026,
  3 đêm, 2 khách, CONFIRMED, flag "Đã khai báo online (2)"
- R-2026-000017, Trần Quốc Bảo, phòng 118, 29/11/2026 – 30/11/2026, 1 đêm,
  1 khách, CONFIRMED, flag "Đến muộn"
- R-2026-000009, Lê Phạm Minh Châu, phòng 402, 28/11/2026 – 01/12/2026,
  3 đêm, 3 khách, CHECKED_IN
- R-2026-000003, Đặng Văn Tuấn, phòng 210, 25/11/2026 – 29/11/2026, 4 đêm,
  2 khách, CHECKED_IN, flag "Quá hạn trả phòng" (shown on the departures tab)
Design for up to ~40 rows per tab; keep rows compact (about 44px).
```

## 3. Reservation detail (with folio)

```
Design the **Reservation detail** screen, including the guest folio. This is
the busiest screen of the module: a receptionist checks guests in and out and
takes payments here.

Layout (single scrolling page, max-w-5xl, 1024px must not scroll sideways):
1. Back link "Quay lại danh sách đặt phòng" (lucide ChevronLeft) to the
   reservations list.
2. Header: reservation code as H1, status badge next to it, and the action
   buttons on the right: "Nhận phòng" (primary, CONFIRMED only), "Hủy đặt
   phòng" (destructive outline, CONFIRMED only), "Hoàn tác nhận phòng"
   (outline, CHECKED_IN, shown only on the business day of the check-in),
   "Trả phòng" (primary, CHECKED_IN), "Hoàn tác trả phòng" (outline,
   CHECKED_OUT, within a day of the check-out). Each action is hidden unless
   the matching permission flag is true; the server still has the last word.
3. Summary grid (2–3 columns of label/value pairs): Khách, Phòng, Lưu trú
   ("29/11/2026 – 02/12/2026 (3 đêm)"), Số người lớn, Giá phòng/đêm, Tổng tiền
   phòng, Nguồn đặt (Khách vãng lai / Điện thoại / OTA + kênh, e.g. "OTA ·
   Booking.com"), Mã đặt phòng OTA (whenever a reference is set, whatever
   the source), Ngày tạo, Ghi chú.
4. Section "Khách lưu trú" (only if canReadStays and status is CHECKED_IN or
   CHECKED_OUT): one card per adult with loại giấy tờ (CCCD / Hộ chiếu /
   Khác), số giấy tờ, họ tên, ngày sinh, quốc tịch, địa chỉ, and for foreign
   guests số thị thực and ngày nhập cảnh. Quốc tịch is the 2-letter ISO code
   ("VN", "US"). Each card has "Sửa thông tin giấy tờ" (opens
   an inline edit form, only while CHECKED_IN and canCheckIn) and a "Xem ảnh
   giấy tờ" control that reveals the ID photo (lucide ImageIcon); ID numbers
   are personal data, so show the number partly masked until revealed.
5. Section "Check-in trực tuyến" (any CONFIRMED reservation): shows
   "Chưa có liên kết cho khách" or "Đang có liên kết cho khách, Tạo lúc …,
   hết hạn …". Buttons (need canCheckIn): "Tạo liên kết" ("Tạo lại liên
   kết" when one exists) and "Thu hồi liên kết". A freshly created link is
   shown once in a read-only input with "Sao chép liên kết" and "Ẩn liên
   kết" (the server cannot show it again; hint "Liên kết cũ sẽ không còn
   dùng được."). Below, only with canReadStays, "Khách đã gửi thông tin":
   one row per submission
   with name, ID type + number, ngày sinh · quốc tịch, optional visa/entry,
   "Gửi lúc …", a "Khách đã chỉnh sửa: …" note when the guest edited fields,
   and a "Dùng để nhận phòng" button (opens the Check-in dialog prefilled).
   Empty text: "Chưa có khách nào gửi thông tin"
6. Section "Hóa đơn phòng" (only if canReadFolio):
   - Totals strip of four figures: Tiền phòng, Tổng phí phát sinh, Tổng
     thanh toán, Số dư. The balance figure is prominent; when the balance is not zero it is
     visually emphasised (destructive/amber tone plus the text "Còn nợ"), at
     zero it is calm ("Đã thanh toán đủ").
   - "Phí phát sinh" table: Mô tả, Số tiền, and a "Hủy dòng" button per
     row (needs canCharge); header button "Thêm khoản phí". Voided rows
     are struck through with "Đã hủy: <lý do>". Empty text: "Chưa có khoản
     phí nào".
   - "Thanh toán" table: Phương thức (Tiền mặt, Thẻ, Chuyển khoản, OTA),
     Mã tham chiếu, Số tiền, "Hủy dòng" (needs canPay); header button
     "Thêm thanh toán", hidden when the balance is zero (a payment can never
     exceed the balance). Same voided style. Empty text: "Chưa có thanh toán
     nào".
   - The void dialog ("Hủy dòng này?") names the line it voids, e.g.
     "Khoản: Minibar 2 chai nước · 90.000 ₫", and asks for a reason.
   - Rule shown to the user: Check-out is only possible at zero balance. When
     status is CHECKED_IN and the balance is not zero, the "Trả phòng" button
     is replaced by an inline notice "Còn nợ 1.350.000 ₫ — cần thanh toán đủ
     trước khi trả phòng." There is no print button (not supported yet).

States to show: loading (skeleton header), not found ("Không tìm thấy đặt
phòng" with back link), error (Alert + Tải lại), stale (the loaded page with
the amber banner under the back link), plus one full variant per status:
CONFIRMED, CHECKED_IN with non-zero balance, CHECKED_IN with zero balance,
CHECKED_OUT (with "Hoàn tác trả phòng"), CANCELLED (no actions, muted
header). Also one variant for a user with only read permission (no action
buttons, no folio, no stay guests).

Mock data:
- R-2026-000014 · Nguyễn Thị Hồng Nhung · phòng 305 (Deluxe Double) ·
  29/11/2026 – 02/12/2026 (3 đêm) · 2 người lớn · 1.200.000 ₫/đêm · tổng
  3.600.000 ₫ · nguồn OTA · Booking.com · tham chiếu 4821937560 · ghi chú
  "Đến sau 22:00, cần giường phụ".
- Stay guests: CCCD 079185012345, NGUYỄN THỊ HỒNG NHUNG, 14/03/1985, VN,
  "12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh"; Hộ chiếu C1234567, TRAN MINH ANH,
  02/09/1990, US, visa DN-20261120-77, nhập cảnh 27/11/2026.
- Folio: tiền phòng 3.600.000 ₫; phát sinh: Minibar 2 chai nước 90.000 ₫,
  Giặt ủi 150.000 ₫, Giường phụ 300.000 ₫ (đã hủy, "Khách đổi ý");
  thanh toán: OTA 2.400.000 ₫ (tham chiếu BK-2210), Tiền mặt
  1.000.000 ₫ → còn lại 350.000 ₫ (non-zero balance demo).
```

## 4. Check-in dialog

```
Design the **Check-in dialog** opened from the reservation detail. A
receptionist checks in a CONFIRMED reservation by recording one identity per
adult, optionally scanning the CCCD, and optionally moving the guest to another
room of the same type.

Dialog: shadcn Dialog, sm:max-w-2xl, max-h-[90vh] with internal scroll, sticky
footer. Title "Nhận phòng"; description "Ghi nhận giấy tờ của từng khách người
lớn cho R-2026-000014 (phòng 305)."

Body: one fieldset (card) per adult, legend "Khách 1", "Khách 2", … It starts
with one card per booked adult (minimum 1); the receptionist matches it to who
actually arrived: "Thêm khách" below the cards adds one (up to the room type's
capacity when known; the server checks it either way) and "Bớt khách" on a
card removes that guest (never below 1; the other cards keep their data).
When the count differs from the booking a small hint says "Đặt cho 2 người
lớn, nhận phòng 3 người." The server stores the actual count. Each fieldset
contains, top to bottom:
- Optional select "Điền từ thông tin khách gửi" listing the submissions the
  guests made through the online check-in link (by name). Shown only when
  submissions exist. Choosing one fills the block; a submission can serve only
  one block, so already-used ones are not offered again. Clearing the choice
  empties the block again.
- Scan area: file input "Quét ảnh CCCD" (take or upload a photo of the card).
  A photo over 10 MB is refused at once ("Tệp quá lớn. Ảnh phải nhỏ hơn
  10 MB."). While the server reads it: "Đang đọc ảnh…" with a Loader2
  spinner. On success the fields below are filled (the receptionist can still
  edit them) and the note "Đã đính kèm ảnh giấy tờ" with a "Bỏ ảnh" link
  appears; on failure an inline error and the form stays editable.
- Fields in a 2-column grid: Loại giấy tờ (select: CCCD / Hộ chiếu / Khác),
  Số giấy tờ, Họ và tên, Ngày sinh (date), "Quốc tịch (2 chữ cái)" (a 2-letter
  ISO code, default "VN"), Địa chỉ, and, for foreign guests, Số thị thực and
  Ngày nhập cảnh (date).
  Each field has inline error text under it (destructive) with aria-invalid;
  the server can also return per-guest, per-field errors, so make errors
  addressable by guest index.
After the blocks, if the user may read rooms and swap targets exist (in-service
rooms of the same room type): a select "Đổi phòng" with the default option
"Giữ phòng 305". When there are no targets, hide it.

Footer: "Hủy" (outline) and "Nhận phòng" (primary; disabled while submitting
and while a scan is being read). A form-level Alert above the body for errors
that are not tied to one field (e.g. "Phòng đang có một lượt lưu trú khác
chưa trả phòng."). Check-in sends no version, so there is no "changed by
someone else" error here; when the refusal says the reservation's status moved
on, the page behind the dialog reloads.

Closing never loses typed identity data by accident: a click outside the
dialog does nothing, and Escape or "Hủy" with anything entered replaces the
footer with an inline confirmation "Thông tin giấy tờ đã nhập sẽ bị mất. Đóng
mà không nhận phòng?" ("Tiếp tục nhập" / "Bỏ thông tin và đóng").

States to show: pristine with 2 adults; first adult prefilled from an online
submission and the second empty; 3 guests on a 2-adult booking (with the
hint); scanning in progress; scan attached; field errors on guest 2 ("Trường
này là bắt buộc"); form-level error ("Phòng đang có một lượt lưu trú khác
chưa trả phòng."); the discard confirmation; submitting; foreign-guest
variant showing visa and entry-date fields; a variant with the room-swap
select.

Mock data:
- Guest 1 (from online submission): CCCD 079185012345, Nguyễn Thị Hồng Nhung,
  14/03/1985, VN, "12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh".
- Guest 2 (foreign): Hộ chiếu C1234567, Tran Minh Anh, 02/09/1990, US,
  thị thực DN-20261120-77, nhập cảnh 27/11/2026.
- Swap targets for room 305: 307, 309 (Deluxe Double, in service).
```
