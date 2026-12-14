# claude.ai/design prompts — Dental desk (desktop)

Paste the **Design Brief** block first in a new claude.ai/design conversation,
then paste one **screen prompt** at a time. Each prompt is self-contained apart
from the brief. The generated components should be **presentational**: all
user-facing text and data come in as props (the app translates i18n keys and
fetches data), so Claude wires them to the existing hooks locally.

The screens already exist in code (`desktop/src/plugins/dental/`); these prompts
ask for a considered visual pass over what is built, not new behaviour.

## 1. Design Brief (paste first)

```
Design Brief — dental clinic desk for an on-premise clinic CRM.

Product: desktop app (Tauri window, designed for 1280×800 and it must still
work at 1024×768; no mobile layout) used by receptionists in small dental
clinics in Vietnam, all day, often with a patient standing at the desk or on
the phone. Enterprise software feel: calm, professional, dense-but-breathable.
No gradients, no marketing fluff, no illustrations.

Language: Vietnamese-first UI with a VI/EN toggle. Labels, buttons and
Vietnamese diacritics (ă â đ ê ô ơ ư and tone marks) must never clip; plan for
labels of ~25 characters and for English strings ~30% shorter or longer.
Pass every string in as a prop; do not hardcode copy beyond sensible defaults.

Formats: dates DD/MM/YYYY, times 24-hour HH:mm, date-time "DD/MM/YYYY HH:mm".

Clinic time: every time on every screen is clinic time (Asia/Ho_Chi_Minh,
UTC+7) whatever time zone the computer is in. Forms that take a time carry the
hint "Giờ theo giờ phòng khám (UTC+7)." and detail pages show it once under
the header.

Tech: React 18 + TypeScript functional components, Tailwind CSS v4, shadcn/ui
(style new-york, base color neutral, CSS variables), icons from lucide-react.
Use shadcn primitives (Card, Button, Badge, Tabs, Table, Dialog, Input, Label,
Select, Separator, Alert, Skeleton). Light and dark mode through the CSS
variables (bg-background, text-foreground, text-muted-foreground, border,
destructive). No hardcoded hex colors.

App shell (already built, design the screens to sit inside it): a top header
(app name, sync pill, VI/EN toggle, user name, "Đăng xuất") over a left sidebar
of w-56 with the page content to its right. The sidebar groups links by
plugin: the core links first with no heading (Bảng điều khiển, Người dùng,
Vai trò), then one group per plugin under a small uppercase muted heading,
e.g. "KHÁCH SẠN" (Lễ tân, Đặt phòng, Phòng, Khách) and "NHA KHOA" (Lịch hẹn,
Yêu cầu đặt lịch, Bệnh nhân). The active link has a muted background and
medium weight. A link or a whole group the user has no permission for is not
rendered at all; a group with no visible links disappears with its heading.

Cross-cutting rules:
- Appointment status badges: BOOKED "Đã đặt" (neutral/blue), ARRIVED "Đã đến"
  (green), CANCELLED "Đã hủy" (destructive, muted), NO_SHOW "Không đến"
  (amber). Booking-request status badges: PENDING "Đang chờ" (amber),
  CONFIRMED "Đã xác nhận" (green), DECLINED "Đã từ chối" (destructive, muted),
  EXPIRED "Quá hạn" (muted grey). Always text plus color, never color alone.
- Permission-gated actions are HIDDEN (not disabled) when the user lacks the
  permission; the layout must still look intentional without them.
- Every data region has five states: loading (role="status" skeleton or text),
  empty (one calm sentence), error (an Alert with a Reload button, only when
  nothing was loaded yet), loaded, and stale: a background refresh failed
  after data was shown, so the data stays with a small amber banner above it
  ("Không làm mới được dữ liệu: <lý do> Đang hiển thị dữ liệu đã tải trước
  đó." + "Tải lại"); open dialogs stay open.
- Detail pages have a back link at the top-left ("Quay lại", lucide
  ChevronLeft). It returns to the page the user came from (the day list on a
  date, the requests inbox on a tab with its filters, or the patient's other
  page), not to a fixed place.
- Conflict: when another staff member changed the record first, an inline
  Alert says it was changed by someone else and offers "Tải lại". Dialogs show
  refusals inline above the footer and stay open; the one exception is the
  pre-visit "Áp dụng" dialog, which closes on a refusal and the section behind
  it shows the message with "Tải lại".
- Health data is sensitive: the pre-visit form, a booking request and the
  patient's visit link are shown only while the screen is open and are never
  stored on the computer. Design these areas to feel deliberate and quiet
  (a small lock or shield icon beside the section title is welcome), not
  alarming.
- Keyboard-friendly: visible focus rings, real labels tied to inputs, dialogs
  trap focus, Enter submits forms, table rows open with Enter.
- Output single presentational components with typed props and a small mock
  data file so they can be previewed; no routing, no API calls, no global state.
```

## 2. Sidebar and shell

```
Design the **app shell with the plugin-grouped sidebar**, shown with the dental
day list as its content.

Layout: full-height window. Header (h-14, border-bottom): app name left; right:
a sync status pill, VI/EN toggle, the signed-in username in muted text, and an
outline small button "Đăng xuất" with a LogOut icon. Below: a flex row with a
nav of w-56 (border-right, own vertical scroll, p-3, text-sm) and the main
area filling the rest.

Sidebar content, top to bottom:
1. Core links, no heading: "Bảng điều khiển", "Người dùng", "Vai trò".
2. Group "KHÁCH SẠN" (text-xs, uppercase, semibold, muted, with spacing above):
   "Lễ tân", "Đặt phòng", "Phòng", "Khách".
3. Group "NHA KHOA": "Lịch hẹn", "Yêu cầu đặt lịch", "Bệnh nhân".
Each link is a block with rounded corners, px-2 py-1.5, muted text that
darkens on hover; the active link has a muted background and medium weight.
Use real headings (h2) for the group titles and an aria-label "Điều hướng" on
the nav.

Permissions decide what is rendered: show variants for (a) an admin (all
groups), (b) a dental receptionist (core "Bảng điều khiển" only, then NHA
KHOA with all three links; no KHÁCH SẠN group at all), (c) a hotel-only user,
(d) a dental user without booking permission (NHA KHOA shows only "Lịch hẹn"
and "Bệnh nhân"). At 1024×768 the sidebar stays w-56 and nothing overflows.

Props:
interface ShellProps {
  appTitle: string; username: string; logoutLabel: string; navLabel: string;
  coreItems: { to: string; label: string; end?: boolean }[];
  groups: { id: string; label: string; items: { to: string; label: string; end?: boolean }[] }[];
  activePath: string;
  children: React.ReactNode;
}
```

## 3. Day list (home of the dental module)

```
Design the **Day list**, the home screen of the dental module ("Lịch hẹn").

Layout:
- Page title "Lịch hẹn" top-left; a primary button "Lịch hẹn mới" top-right
  (only if canWrite is true).
- Optional amber notice under the title, only when the user may read booking
  requests and some are waiting: "3 yêu cầu đặt lịch trực tuyến đang chờ." with
  an underlined link "Xem yêu cầu". Calm, one line, not a modal.
- A date row: outline small button "Ngày trước", a labelled date input "Ngày"
  (type=date, w-44), outline small button "Ngày sau". The date defaults to
  today in clinic time and follows it by itself (it moves on at midnight clinic
  time) until the receptionist picks another day. A picked day is part of the
  page address, so coming back from an appointment lands on that same day.
- A table (accessible caption "Lịch hẹn ngày 20/12/2026") sorted by start
  time. Columns: Giờ (start time HH:mm, bold, with the length in muted small
  text, "30 phút"), Bệnh nhân (name, with the phone number in muted small text
  under it, and a small secondary badge "Đã gửi phiếu" when the patient has
  submitted the pre-visit form), Nha sĩ, Lý do, Trạng thái (status badge), and
  an actions cell (only if canWrite). The whole row is clickable (and focusable,
  Enter opens) to the appointment page.
- Actions cell, only for BOOKED rows: a small primary button "Đã đến" and,
  once the start time has passed, a small outline button "Không đến". A
  future appointment has no "Không đến" button at all (a patient cannot be a
  no-show before the appointment started). Other statuses have an empty
  actions cell. Clicking an action button must not open the row.
- A short toast confirms each action ("Đã ghi nhận bệnh nhân đến" / "Đã ghi
  nhận bệnh nhân không đến").
- An inline error Alert above the table when an action fails (for example the
  appointment changed meanwhile); it carries "Tải lại" and the day reloads
  behind it. Moving to another day clears it.

States to show: loading; empty ("Không có lịch hẹn nào trong ngày này.");
error with "Tải lại"; loaded with the data below; stale (loaded rows plus the
amber banner); a variant with canWrite=false (no "Lịch hẹn mới", no actions
column); a variant with the pending-requests notice; a variant on a past day
where every BOOKED row shows "Không đến".

Mock data (20/12/2026, clinic time, "now" is 09:40):
- 08:30, 30 phút, Nguyễn Văn An, 0912 345 678, Bs. Lê Minh, "Lấy cao răng",
  ARRIVED, "Đã gửi phiếu"
- 09:00, 45 phút, Trần Thị Bích, 0987 654 321, Bs. Lê Minh, "Đau răng hàm",
  BOOKED (start passed: shows "Đã đến" and "Không đến")
- 10:30, 30 phút, Phạm Quốc Huy, 0903 111 222, (no dentist), "Khám tổng quát",
  BOOKED, "Đã gửi phiếu" (future: only "Đã đến")
- 14:00, 60 phút, Đặng Thu Hà, 0933 222 111, Bs. Trần Lan, "Nhổ răng khôn",
  BOOKED (future)
- 15:30, 30 phút, Võ Minh Khôi, 0977 000 123, Bs. Trần Lan, "Khám tổng quát",
  CANCELLED
Design for up to ~30 rows per day; keep rows compact (about 48px).
```

## 4. New appointment

```
Design the **New appointment** page (title "Lịch hẹn mới"), a single-column
form (max-w-3xl). There is no back link: the footer has a text link "Hủy".

Sections, top to bottom:
1. Appointment: Ngày hẹn (date), Giờ bắt đầu (time), Thời lượng (phút)
   (number, 5 to 480, default 30) on one row; under them the hint "Giờ theo
   giờ phòng khám (UTC+7)."; then Nha sĩ (không bắt buộc, max 200 characters)
   and Lý do khám (không bắt buộc, max 500 characters).
2. Patient, a bordered group "Bệnh nhân". Users who may read patients get two
   modes chosen by a segmented control: "Bệnh nhân đã có" and "Bệnh nhân
   mới"; users who may not read patients see only the new-patient form.
   - Existing: a search input "Tìm bệnh nhân" (placeholder "Họ tên hoặc số
     điện thoại"). Typing digits searches by phone, but only once the number
     looks complete (at least 9 digits); until then a calm hint "Nhập đủ số
     điện thoại để tìm theo số điện thoại, hoặc nhập họ tên." replaces the
     results. Results are a compact list of buttons (name, with the phone in
     muted text beside it); choosing one marks it pressed and shows the line
     "Đã chọn: Nguyễn Văn An (0912 345 678)"; choosing another replaces it.
     Validation text when none chosen: "Hãy chọn một bệnh nhân."
   - New: the patient form fields inline (Họ và tên, Số điện thoại, Ngày sinh,
     Loại giấy tờ select with "Không có" / CCCD / Hộ chiếu / Giấy tờ khác, Số
     giấy tờ, Quốc tịch (mã 2 chữ cái), Địa chỉ), stacked in one column.
3. Footer: a text link "Hủy" and the primary "Tạo lịch hẹn" ("Đang tạo…" while
   submitting). On success a toast "Đã tạo lịch hẹn" and the app opens the new
   appointment.
Inline field errors in destructive text with aria-invalid ("Bắt buộc",
"Thời lượng phải từ 5 đến 480 phút."). A form-level Alert for refusals the
server sends, for example "Số điện thoại không hợp lệ." on the new patient's
phone (it appears beside that field). Booking here never checks chairs, so
there is no "slot full" refusal on this page; only confirming an online
request does.

States: pristine; patient chosen; partial phone typed (hint); new-patient
mode; field errors; submitting; refusal Alert.
```

## 5. Appointment page (with the visit link and the pre-visit form)

```
Design the **Appointment page**: the busiest dental screen. A single scrolling
page, max-w-5xl, 1024px must not scroll sideways.

Layout:
1. Back link "Quay lại" (returns to wherever the user came from).
2. Header: patient name as H1, status badge, and, if the patient has sent the
   form, a secondary badge "Đã gửi phiếu". Under it a definition grid (2
   columns, 4 on wide): Điện thoại, Ngày hẹn, Giờ (start time with the length
   in muted small text), Nha sĩ, Lý do, Tạo lúc. One muted small line under the
   grid: "Giờ theo giờ phòng khám (UTC+7)."
3. Action bar (role=toolbar, only if canWrite and status is BOOKED): "Đã đến"
   (primary); "Không đến" (outline) which appears only once the start time has
   passed; "Đổi lịch" (outline); "Hủy lịch hẹn" (destructive). Other statuses
   have no action bar.
   "Đã đến" and "Không đến" show a toast ("Đã ghi nhận bệnh nhân đến" / "Đã
   ghi nhận bệnh nhân không đến").
4. Section "Liên kết khám cho bệnh nhân" (only while BOOKED): the patient
   opens this link on their phone to fill in the pre-visit form.
   - Status line: "Chưa có liên kết" or "Đang có liên kết, hết hạn 20/12/2026
     09:00".
   - Buttons (canWrite): "Tạo liên kết" (when none) or "Tạo lại liên kết"
     (with the hint "Liên kết cũ sẽ không còn dùng được.") and "Thu hồi liên
     kết" (outline destructive; opens a confirm dialog "Thu hồi liên kết
     này?" / "Bệnh nhân sẽ không dùng được liên kết hiện tại nữa." / "Giữ
     liên kết" + "Thu hồi").
   - A freshly created link is shown ONCE: a labelled read-only input "Liên
     kết cho bệnh nhân (chỉ hiện một lần, hãy sao chép ngay)", with buttons
     "Sao chép liên kết" (Copy icon; toast "Đã sao chép liên kết") and "Ẩn liên
     kết". Once hidden, or after leaving the page, it can never be shown again;
     design the one-time state so this is obvious (amber accent, the hint
     text), and the afterwards state ("Đang có liên kết") to look settled.
5. Section "Phiếu khám bệnh nhân đã gửi" (only if the patient submitted the
   form and the user may read it; sensitive: use the quiet lock treatment from
   the brief). A two-column definition list:
   - Giấy tờ tùy thân: Họ và tên, Ngày sinh, Loại giấy tờ (CCCD / Hộ chiếu /
     Giấy tờ khác), Số giấy tờ, Quốc tịch (country name in the UI language),
     Địa chỉ. For a child's form there is no identity: the line "Không có giấy
     tờ (phiếu của trẻ em do phụ huynh điền)" plus Phụ huynh and Số điện thoại
     phụ huynh. Optionally Số điện thoại.
   - Dị ứng ("Không dị ứng" or a comma list such as "Penicillin, Thuốc tê",
     "Dị ứng khác: …"), Thuốc đang dùng ("Không dùng thuốc" or free text),
     Lý do khám (e.g. "Đau hoặc khó chịu: đau răng hàm dưới bên trái").
   - An amber line when the patient edited scanned fields: "Bệnh nhân đã sửa
     sau khi quét giấy tờ: Họ và tên, Địa chỉ".
   - A muted footer line: "Đồng ý xử lý dữ liệu lúc 19/12/2026 21:14 (bản
     thông báo booking-2026-11) · Gửi lúc 19/12/2026 21:14".
   - When an ID photo exists: outline small button "Xem ảnh giấy tờ" which
     toggles to "Ẩn ảnh giấy tờ" and shows the photo (max-h-64, rounded,
     bordered); alt text "Ảnh giấy tờ của bệnh nhân"; fallback "Không có ảnh
     giấy tờ."
   - Primary button "Áp dụng vào hồ sơ bệnh nhân" (only if the user may write
     patients and the appointment is BOOKED or ARRIVED). It opens a dialog
     "Áp dụng phiếu vào hồ sơ?" with the body "Chỉ các thông tin bệnh nhân đã
     điền trong phiếu mới thay thế thông tin trong hồ sơ; trường để trống được
     giữ nguyên." and buttons "Không áp dụng" / "Áp dụng". Under the body a
     line names the record that will be overwritten: "Hồ sơ sẽ bị ghi đè:
     Trần Thị Bích"; when the name on the form differs from the record's an
     amber note adds "Họ tên trong phiếu (X) khác với hồ sơ (Y)." A refusal
     because the form or the patient changed meanwhile closes the dialog and
     the section shows it inline with "Tải lại"; the form reloads.
6. Dialog "Đổi lịch hẹn": Ngày hẹn, Giờ bắt đầu, Thời lượng (phút), Nha sĩ,
   the clinic-time hint, "Hủy" and "Lưu". Dialog "Hủy lịch hẹn này?" with
   "Lịch hẹn của Trần Thị Bích lúc 09:00 ngày 20/12/2026 sẽ bị hủy." and
   "Giữ lịch hẹn" / "Hủy lịch hẹn" (destructive).

States to show: loading; not found ("Không tìm thấy lịch hẹn này." with a link
back to the day list); error with "Tải lại"; stale; BOOKED before the start
(no "Không đến"); BOOKED after the start (with "Không đến"); BOOKED with no
link; BOOKED with an active link; the one-time new link; BOOKED with a
submitted form (adult, with scan); a child's form; ARRIVED (no action bar, no
link section, form still visible with Apply); CANCELLED (muted, no actions);
read-only user (no action bar, no link buttons, no Apply); a user without
form permission (the form section is simply absent).

Mock data:
- Trần Thị Bích, 0987 654 321, 20/12/2026 09:00, 45 phút, Bs. Lê Minh, "Đau
  răng hàm", tạo lúc 18/12/2026 16:02.
- Form: CCCD 079185012345, TRẦN THỊ BÍCH, 14/03/1990, VN, "12 Nguyễn Huệ,
  Quận 1, TP. Hồ Chí Minh"; dị ứng Penicillin; thuốc: "Thuốc huyết áp buổi
  sáng"; lý do: Đau hoặc khó chịu - "đau răng hàm dưới bên trái"; đã sửa:
  Địa chỉ.
- Child form: no identity; Phụ huynh Trần Văn Cường, 0903 111 222; dị ứng:
  Không; thuốc: Không; lý do: Khám tổng quát.
```

## 6. Booking requests inbox and request page

```
Design two screens: the **Requests inbox** ("Yêu cầu đặt lịch") and the
**Request page**. Patients book online on the clinic's public page; each
request holds a time slot but is not an appointment until staff confirm it.

Inbox layout:
- H1 "Yêu cầu đặt lịch".
- shadcn Tabs: "Đang chờ" (default), "Đã xác nhận", "Đã từ chối", "Quá hạn".
- A filter row: "Từ ngày" and "Đến ngày" date inputs (w-44), both optional,
  a range of requested clinic dates. The tab and the two dates are part of
  the page address, so coming back from a request restores exactly this view
  (do not design a separate "reset" state beyond clearing the dates).
- A table (caption "Yêu cầu đặt lịch trực tuyến") sorted by requested time.
  Columns: Mã yêu cầu (small), Giờ hẹn mong muốn ("20/12/2026 09:00" with
  the length "45 phút" in muted small text), Họ và tên (name, phone in muted
  small text under it), Ngày sinh, Lý do khám (Khám tổng quát / Đau hoặc khó
  chịu / Lấy cao răng / Lý do khác), Trạng thái (badge), Gửi lúc. Rows are
  clickable and focusable, Enter opens.
- Empty: "Không có yêu cầu nào."
States: loading, empty, error, stale, loaded on each tab.

Request page layout (max-w-5xl): back link "Quay lại" (returns to the inbox
with its tab and dates); H1 patient name with the status badge; a definition
grid: Số điện thoại, Ngày sinh, Lý do khám, Mã yêu cầu, Giờ hẹn mong muốn,
Gửi lúc, plus the clinic-time hint line.
- "Ghi chú của bệnh nhân": the free-text note, line breaks kept, only when
  present.
- "Bệnh nhân đã có cùng số điện thoại": a short list ("Nguyễn Văn An (sinh
  14/03/1990)") when records with the same phone already exist.
- CONFIRMED: an underlined link "Mở lịch hẹn" (only for users who may read
  appointments). DECLINED: "Lý do từ chối: …".
- Action bar (role=toolbar) only while PENDING: "Xác nhận" (primary; shown
  only if the user may both write booking requests and write appointments) and
  "Từ chối" (outline; needs booking write only). Read-only users see neither.
- Sensitive: the request holds health-adjacent personal data; use the quiet
  lock treatment from the brief.

Dialog "Xác nhận yêu cầu đặt lịch" (description: name, requested date and
time, and the clinic-time hint):
- Radio group "Bệnh nhân": one radio per same-phone match ("Nguyễn Văn An
  (sinh 14/03/1990)") and a last radio "Tạo bệnh nhân mới từ yêu cầu". When
  there ARE matches, nothing is preselected and the primary button stays
  disabled until the receptionist picks one on purpose (design this so it is
  clear why the button is off). With no matches, "Tạo bệnh nhân mới từ yêu
  cầu" is preselected. A user who may not read patients cannot see matches:
  the group then carries a one-line muted note that existing patients with
  this phone cannot be checked and a new record will be created.
- Fields prefilled with the requested slot: Ngày hẹn, Giờ bắt đầu, Thời lượng
  (phút), and Nha sĩ (không bắt buộc). Inline errors as in the brief.
- Footer: "Hủy", primary "Xác nhận và đặt lịch". If the slot is already full
  the dialog shows an inline Alert with the server's message and the footer
  gains a destructive button "Vẫn đặt lịch" (book anyway). It is never shown
  before that refusal, and editing any field removes it again.
- If someone else already decided the request, the Alert says so and the
  confirm buttons disappear, leaving only "Hủy".
- On success a toast "Đã xác nhận yêu cầu và đặt lịch hẹn" and the app opens
  the new appointment.

Dialog "Từ chối yêu cầu này?": body "Giờ hẹn sẽ được trả lại. Lý do chỉ để
nhân viên xem."; a textarea "Lý do (không bắt buộc)" (max 200 characters,
"Lý do tối đa 200 ký tự."); "Giữ yêu cầu" and destructive "Từ chối yêu cầu".

States to show: loading; not found ("Không tìm thấy yêu cầu này."); error;
stale; PENDING with two matches (confirm needs a pick); PENDING with no
matches; PENDING for a user who can decline but not confirm; CONFIRMED;
DECLINED with a reason; EXPIRED; the slot-full refusal with "Vẫn đặt lịch";
the already-decided refusal.

Mock data:
- Request R-20261219-0042: Lê Thị Mai, 0912 345 678, sinh 02/09/1988, "Đau
  hoặc khó chịu", 20/12/2026 09:00, 45 phút, gửi lúc 19/12/2026 21:14, note
  "Đau răng hàm dưới bên trái từ hôm qua, sáng nay hơi sưng.", status PENDING.
- Matches: Lê Văn Nam (sinh 11/05/1985) and Lê Thị Mai (sinh 02/09/1988).
- Inbox rows: the request above; R-20261219-0041 Trần Văn Bình, 0903 555 666,
  25/12/2026 14:00, 30 phút, Lấy cao răng; R-20261218-0037 Phạm Ngọc Anh,
  0977 888 999, 21/12/2026 10:30, 30 phút, Khám tổng quát.
```

## 7. Patients

```
Design the **Patients** page ("Bệnh nhân"), a search-first list with an
add/edit dialog.

Layout:
- H1 "Bệnh nhân"; primary button "Thêm bệnh nhân" top-right (only if canWrite).
- A search form (role=search): inputs "Họ tên" and "Số điện thoại", a button
  "Tìm kiếm". Nothing is listed until a search is run; before that a calm
  hint "Nhập họ tên hoặc số điện thoại để tìm bệnh nhân." Name search ignores
  diacritics.
- Results table: Họ và tên, Số điện thoại, Ngày sinh, Số giấy tờ, and (if
  canWrite) a small outline "Sửa" per row. Empty result: "Không tìm thấy bệnh nhân nào."
- Dialog "Thêm bệnh nhân" / "Sửa bệnh nhân": Họ và tên, Số điện thoại, Ngày
  sinh, Loại giấy tờ (Không có / CCCD / Hộ chiếu / Giấy tờ khác), Số giấy tờ, Quốc
  tịch (mã 2 chữ cái), Địa chỉ, stacked in one column; "Bắt buộc" under empty required
  fields; "Hủy" and "Lưu". Saving a patient someone else changed shows the
  "changed by someone else" Alert with "Tải lại". Toasts "Đã thêm bệnh nhân"
  and "Đã cập nhật bệnh nhân".

States: pre-search hint; loading; results; empty; error; stale; read-only user
(no add, no edit column); dialog pristine, with field errors, with the
conflict Alert.

Mock data: Nguyễn Văn An 0912 345 678 14/03/1990; Nguyễn Văn Ân 0905 222 333
02/09/1985; Nguyễn Thị Hồng An 0988 777 666 27/11/2001.
```
