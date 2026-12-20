# CRM System

A flexible, plugin-driven on-premises CRM platform — think 1C/Misa-style architecture built on modern Java.

## Architecture

```
crm-system/
├── server/                 # Maven reactor — the "Server Pack" installed on company server
│   ├── plugin-api/         #   types plugins compile against (PluginActivator, recorders, PluginProblem)
│   ├── plugins/hotel/      #   the hotel vertical; builds hotel-<version>-plugin.zip
│   ├── foundation/         #   the Spring Boot 3.4.1 app (the server itself)
│   └── scripts/            #   remote-verify.sh (build + test on the homelab docker-host)
└── desktop/                # Tauri 2 + React 18 — thin desktop client installed on workstations
```

**Server Pack** runs on a dedicated on-premises machine and is shared across all workstations. **Desktop Client** connects to the server. It has a Rust SQLite cache and WebSocket/polling sync layer, but the screens are online-first for now (they read and write through the server and do not use the cache yet).

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Spring Boot 3.4.1, Java 21, PostgreSQL 15+ |
| ORM / Migrations | Hibernate/JPA, Flyway |
| Security | Spring Security, JWT (JJWT 0.12.6), BCrypt |
| Desktop Shell | Tauri 2 (Rust), React 18, TypeScript, Tailwind CSS |
| Export | Apache POI 5.3.0 (Excel), DocxStamper (Word) |
| Tests | JUnit 5, Testcontainers (real Postgres), REST Assured |

## Plugin Model

Each plugin is a ZIP package that:
- Loads via a dedicated `URLClassLoader` (parent-last isolation) and its own Spring child context
- Owns its own Postgres schema (e.g., `hotel`, `dental`); its JPA entities may map only that schema. The manifest `schema` must match `^[a-z][a-z0-9_]{1,62}$` and may not be `public`, Foundation's default schema, `information_schema` or `pg_*`; a schema already used by another plugin (earlier in file-name order, or in `plugin_registry`) fails the later plugin before it is migrated
- Gives its JPA entities plugin-specific names (`@Entity(name = "HotelRoom")`): entity names are global to the shared persistence unit, so a name already taken by Foundation or an earlier plugin makes the plugin `LOAD_FAILED`
- Runs its own Flyway migrations on install
- Declares permissions (and, optionally, i18n bundles and custom JSON form metadata)

How it behaves at runtime:
- **URL prefix:** a plugin's controllers are served under `/api/v1/plugins/{route}/…`. `route` is an optional `plugin.yaml` field; it defaults to the last segment of the plugin id (`com.crm.hotel` → `hotel`). Routes of a plugin that is disabled or failed to load return 404.
- **Deny by default:** every plugin handler method must carry `@PreAuthorize` (on the method or its class). A plugin with an unguarded handler method gets none of its routes and is `LOAD_FAILED`.
- **Install:** restart-required, no hot reload. Plugin ZIPs are read from the directory in `foundation.plugins.directory` (env `PLUGINS_DIR`, default `plugins`). The hotel ZIP ships inside the server image at `/app/plugins`, so a normal deploy installs it with no manual step.
- **Permissions:** on load the plugin's `permissions-declared` keys are written to `permissions` and granted to the `admin` role when first inserted (a later removal of a grant survives restarts). Permissions reach a user through the JWT at login, so **an admin must log in again after a plugin is first installed, and after an upgrade that adds permissions** (hotel 0.2.0 adds six, below).
- **Failure isolation:** a ZIP whose package or manifest is invalid (zip-slip entries, missing or malformed `plugin.yaml`, an invalid or reserved `schema`) is rejected with a warning in the server log and is not registered, so there is no `plugin_registry` row for it. Once the manifest parses, a failure in the migration, entity mapping (invalid, out-of-schema or clashing entities), classloader or entry point, child context, routes or permission registration marks the plugin `LOAD_FAILED` with the reason in `plugin_registry.error_message`. The one exception is a plugin whose schema another plugin already uses: `plugin_registry.schema_name` is unique, so it gets no row and its failure is only in the server log. Either way the server still starts with the other plugins.
- **Upgrades:** if two ZIPs declare the same plugin id, only the first in file-name order is loaded. Remove old versions when upgrading (`hotel-0.9.0.zip` sorts before `hotel-1.0.0.zip`, so the old one would win).

## MVP — Hotel PMS

**Tier 1 (Front-desk):** Guest profiles · Room management · Reservations · Check-in / Check-out · Folio with VAT + service charge · Police reporting (Khai báo lưu trú) · Excel/Word export

**Tier 2 (Mobile):** Pre-arrival QR check-in/out via emailed link · Self-service guest flow

## Security

- Single-tenant per Server Pack installation
- Local authentication + short-lived JWT (15 min access / 7 day refresh with rotation)
- RBAC with fine-grained permission keys (e.g., `hotel.checkin.perform`)
- Hash-chained audit log (SHA-256, tamper-detectable)
- App-level AES-GCM field encryption for sensitive data (passport numbers, ID numbers)

## Getting Started

### Prerequisites

- Java 21+
- Maven 3.9+
- PostgreSQL 15+ (running locally or via Docker)
- Docker (for integration tests via Testcontainers)
- Node 20+ + pnpm (for the desktop client)
- Rust 1.75+ + Tauri CLI (for the Tauri shell)

### Run the server

`server/` is a Maven reactor (`plugin-api`, `plugins/hotel`, `foundation`); the application is the `foundation` module. Build everything once, put the hotel ZIP in the plugin directory, then run from `server/foundation`:

```bash
cd server
mvn -B -DskipTests install                      # plugin-api, the hotel ZIP, foundation
cp plugins/hotel/target/hotel-*-plugin.zip foundation/plugins/
cd foundation
cp src/main/resources/application.yml src/main/resources/application-local.yml
# edit application-local.yml with your DB credentials
export JWT_SECRET="$(openssl rand -hex 32)"     # required: the server will not start without it
mvn spring-boot:run -Dspring-boot.run.profiles=local
```

The plugin directory is relative to the working directory (`foundation/plugins` here) unless `PLUGINS_DIR` is set. The Docker image build (`server/Dockerfile`) does all of this itself and bakes the hotel ZIP into `/app/plugins`.

> The old `cd server` + `mvn spring-boot:run` no longer works: the parent `pom.xml` is not an application.

### Run the desktop client (dev mode)

```bash
cd desktop
pnpm install
pnpm dev          # React UI on http://localhost:1420
# or:
pnpm tauri dev    # full Tauri window (requires Rust toolchain)
```

### Run desktop tests

```bash
cd desktop
pnpm test         # Vitest + React Testing Library (397 tests)
pnpm lint         # ESLint
```

### Run server tests

Lombok does not compile on every JDK (JDK 27 fails), so the project's tests run on the homelab docker-host (JDK 21 + Docker for Testcontainers) through `server/scripts/remote-verify.sh`. It ships `server/` there, runs Maven in `maven:3.9.9-eclipse-temurin-21-alpine` and exits with Maven's exit code. Run one at a time (it uses a fixed remote directory). Set `DOCKER_TEST_HOST` to change the target (default `root@10.0.0.11`); the script uses ssh-agent unless `HOMELAB_SSH_PASSPHRASE` is set.

```bash
# full gate: unit + integration tests of every module
server/scripts/remote-verify.sh -Pintegration clean verify

# focused run (build the ZIP first, so go through `verify`)
server/scripts/remote-verify.sh -Pintegration clean verify \
  -Dtest='ReservationFlowIT,StayPolicyTest' -Dsurefire.failIfNoSpecifiedTests=false

# hotel-module unit tests only
server/scripts/remote-verify.sh -pl plugins/hotel -am test
```

`-pl foundation -am test` does not work: `foundation` test-depends on the hotel plugin ZIP, which exists only after the hotel module is packaged. Integration tests are tagged `integration` and run only with `-Pintegration`; on a machine with a suitable JDK and Docker, `mvn verify -Pintegration` from `server/` is equivalent.

## Vietnamese Locale

The platform is Vietnamese-first (`vi-VN`): DD/MM/YYYY dates, VND currency (dot-separators, ₫ suffix), and mandatory police reporting for hotel deployments.

## Status

> **Active development** — Foundation platform and plugin runtime complete. Hotel PMS Tier 1 on the server: the booking slice (rooms, guests, availability, reservations) and the stay slice (check-in, folio, check-out, front-desk lists; plugin 0.2.0) the CCCD scan (plugin 0.3.0) and guest online check-in (plugin 0.4.0, `guest-web/`) are done; the dental plugin has pre-visit forms (0.1.0) and an online booking form (0.2.0, server and `guest-web/` page). The desktop hotel front desk and the desktop dental desk are done (online-first).

### What's working

| Area | Status |
|---|---|
| Backend auth | JWT (15 min access + 7 day rotating refresh), BCrypt, Spring Security |
| RBAC | Role/permission model, `@PreAuthorize` on endpoints, Flyway-seeded defaults |
| Audit log | Hash-chained event log (SHA-256, tamper-detectable) |
| Desktop shell | Tauri 2, login UI, auth context + route guards, token refresh interceptor |
| Admin UI | Permission-aware nav, Users list page (requires `core.users.read`) |
| Desktop hotel front desk | Plugin screens under `desktop/src/plugins/hotel/`, permission-gated and online-first (`@tanstack/react-query`): Front desk (arrivals, in-house, departures), reservations list, new reservation (4 steps), reservation detail (stay guests, identity correction, ID photo, online check-in link and submissions, check-in with CCCD scan or online-submission prefill, folio with charges, payments and voids, check-out and undo, cancel), rooms, guests. Desk dates default to the server's business date (06:00 cutoff, Asia/Ho_Chi_Minh); check-in records the adults who actually arrived (add/remove, 1 to the room type's capacity). Not yet: offline cache use, folio printing (no server endpoint) |
| Desktop dental desk | Plugin screens under `desktop/src/plugins/dental/`, permission-gated and online-first: day list of appointments (Arrived, No-show once the start time has passed), new appointment (existing or new patient), appointment page (reschedule, cancel, patient visit link shown once and never cached, the submitted pre-visit form with ID photo and Apply to the patient record), online booking requests inbox (tabs by status, filters kept in the URL) and request page (Confirm with explicit patient choice when the phone matches, "Book anyway" for a full slot, Decline), patients (search, add, edit). All times are clinic time (Asia/Ho_Chi_Minh) whatever the computer's zone; detail back links return to the page the user came from; pre-visit and request data are dropped from memory when their screen closes. The sidebar now groups links by plugin (core, Khách sạn, Nha khoa). Not yet: offline cache use |
| i18n | Vietnamese default, English toggle (VI/EN string bundles) |
| Plugin runtime | Per-plugin classloader + Spring child context, routes under `/api/v1/plugins/{route}`, plugin permissions, per-plugin failure isolation |
| Hotel plugin (server) | Room types and rooms, guests with accent-insensitive search, availability search, create/view/list/cancel reservations; double booking impossible (Postgres exclusion constraint) |
| Hotel plugin 0.2.0 (server) | Booking source (walk-in, phone, OTA with channel and reference); check-in with one identity record per adult and same-type room swap; same-day undo and identity corrections; folio with extra charges, payments (cash, card, transfer, OTA prepayment) and voids, balance never below zero; check-out only at zero balance; arrivals, in-house and departures lists with late/overdue flags; a checked-in room stays blocked until check-out |
| Tests | 397 frontend (Vitest + RTL); backend via Testcontainers (see "Run server tests") |

**Hotel 0.2.0 permissions** (new keys, granted to `admin` on first load; there is no receptionist role yet): `hotel.stays.checkin` (check-in, undo check-in, identity corrections), `hotel.stays.checkout`, `hotel.stays.read` (the identity records, which are personal data), `hotel.folio.read`, `hotel.folio.charge` (add and void charges), `hotel.folio.pay` (add and void payments). The front-desk lists use `hotel.reservations.read`. **Admins must log in again after upgrading to receive them.** Upgrading means replacing `hotel-0.1.0-plugin.zip` with `hotel-0.2.0-plugin.zip` (the server image already does); the V2 migration runs at startup and leaves slice-1 reservations as they were.

### CCCD scan (hotel 0.3.0)

At check-in, staff upload a photo of the guest's CCCD. The server decodes the QR code, returns the identity fields to pre-fill (`idType` CCCD, `nationality` VN), stores the photo in Postgres (table `hotel.id_scan`, JPEG, long edge at most 1600 px) and links it to the guest's identity record.

- **Retention:** a photo is deleted 30 days after upload (hourly job, on the hour, Asia/Ho_Chi_Minh). A stay longer than 30 days loses the photo but keeps the confirmed identity fields. Undo check-in deletes the linked photos at once.
- **Backups:** if Postgres backups are added, they must keep 30 days or less, or deleted photos live on in them.
- **Purge availability:** the purge runs only while the hotel plugin is active; if it is disabled or fails to load, photos are not deleted until it runs again.
- **Privacy:** photos, QR text and decoded values are never written to the audit log, the logs or the change feed (audit holds only the size, and the purge count).
- **Endpoints and permissions:** `POST /api/v1/plugins/hotel/reservations/{id}/id-scans` (multipart `image`; `hotel.stays.checkin`; 201 new, 200 duplicate); `GET .../reservations/{id}/stay-guests/{stayGuestId}/id-scan` (`hotel.stays.read`); `StayGuestRequest.idScanId` (optional) links a scan on check-in or correction (`hotel.stays.checkin`). No new permission keys.
- **Clients** should check that a photo is 10 MB or less before uploading; larger uploads are refused with 413.
- **Plugin ZIPs** may now bundle non-Spring third-party libraries in `lib/` (the hotel ZIP carries `zxing-core` and `zxing-javase`).

### Guest online check-in (hotel 0.4.0)

Before arrival, a guest opens a personal link on a phone, photographs each adult's CCCD (or types a passport), confirms the details and consents. Staff then see the submitted details on the reservation and use them at check-in. The page is `guest-web/` (React, served by nginx-unprivileged on port 8080) at `https://checkin.mathisterben.org` through the Cloudflare Tunnel.

- **Create a link** (staff, `hotel.stays.checkin`; `GET` needs `hotel.reservations.read`): `POST /api/v1/plugins/hotel/reservations/{id}/guest-link` returns the URL once (the token is stored hashed and never shown again; posting again replaces it). `DELETE` revokes it, `GET` shows its status. Only CONFIRMED reservations get a link; it expires at the business-day cutoff (06:00 hotel time) on the day after check-out.

  ```bash
  CRM=http://10.0.0.7:30082
  read -s -p 'Admin password: ' PW; echo
  TOKEN=$(curl -s "$CRM/api/v1/auth/login" -H 'Content-Type: application/json' \
    -d "{\"username\":\"admin\",\"password\":\"$PW\"}" | jq -r '.data.accessToken')
  curl -s -X POST "$CRM/api/v1/plugins/hotel/reservations/<reservation-id>/guest-link" \
    -H "Authorization: Bearer $TOKEN" | jq
  ```

- **Staff view** (`hotel.stays.read`): `GET .../reservations/{id}/pre-arrival-guests` lists the submissions (with the fields the guest edited after the scan); `GET .../pre-arrival-guests/{guestId}/id-scan` returns the photo. The arrivals list shows `preArrivalAdults` per reservation.
- **Retention:** submissions are deleted at check-in, at cancel, and 30 days after submission. Photos follow the existing 30-day rule (see CCCD scan above); photos of submissions that were never checked in go with them. The guest link row itself is kept at check-in and cancel, so a guest who opens the link afterwards sees a "closed" page instead of "invalid"; the hourly purge removes links that expired more than 30 days ago.
- **Known limit:** photos a guest uploaded but never submitted still count toward the 20-scan cap of the reservation until the 30-day purge clears them. Staff hit the cap only after a guest has uploaded 20 photos.
- **Consent:** the guest-web consent text (`guest-web/src/components/ConsentNotice.tsx`, vi/en in `src/i18n`) is marked `TODO(legal)` and must be reviewed by Mathisterben before real guests use it.
- **Public surface:** only `/api/v1/plugins/hotel/public/**` is reachable from the internet, through nginx, which answers 404 for every other `/api` path. Public routes are opt-in per endpoint (`@PublicEndpoint`), rate limited per client (`CRM_PUBLIC_RATE_LIMIT_PER_MINUTE`, default 60), and answer `Cache-Control: no-store` and `X-Robots-Tag: noindex`. The token travels in the `X-Checkin-Token` header (and in the link's `#fragment`, which never reaches a server log), never in a URL path or query.
- **Configuration:**

  | Where | Setting | Meaning |
  |---|---|---|
  | server | `CRM_PUBLIC_PROXY_SECRET` | shared secret (`[A-Za-z0-9_-]{32,}`, make it with `openssl rand -hex 32`) that lets the server trust the client address nginx forwards; empty trusts nothing |
  | server | `CRM_PUBLIC_RATE_LIMIT_PER_MINUTE` | public requests per client per minute (default 60) |
  | hotel plugin | `HOTEL_GUEST_BASE_URL` (property `hotel.guest-base-url`) | link prefix (default `https://checkin.mathisterben.org`) |
  | hotel plugin | `HOTEL_DISPLAY_NAME` (property `hotel.display-name`) | hotel name shown to guests (default `Khách sạn`) |
  | guest-web | `CRM_SERVER_URL` | `scheme://host:port` of the server, no path |
  | guest-web | `CRM_PUBLIC_PROXY_SECRET` | same value as the server's |
  | guest-web | `REAL_IP_FROM` | the only address trusted to send `CF-Connecting-IP`; default `127.0.0.1/32` trusts no proxy, so in production set the exact /32 of the source address nginx sees for tunnel traffic: measure it from the guest-web access log for `/` (it is the address after the tunnel and kube-proxy, not necessarily the connector pod's), or set `externalTrafficPolicy: Local` on the guest-web Service. With the live path (Cloudflare Tunnel → NPM `10.0.0.11:80` → NodePort 30084) it is NPM's `10.0.0.11/32` with `externalTrafficPolicy: Local`. Never a broad range |

  The server logs one INFO line at start saying whether `CRM_PUBLIC_PROXY_SECRET` is configured (never its value) and, at most once a minute, a WARN when a request carries a non-matching `X-Guest-Proxy-Secret` (the two secrets differ). guest-web refuses to start on a malformed `CRM_SERVER_URL`, a weak secret or a bad `REAL_IP_FROM`. CI builds the image as `10.0.0.7:30500/crm-guest-web:latest`; `scripts/smoke-guest-checkin.sh` runs the whole stack on the docker-host.

### Dental pre-visit (dental 0.1.0, now part of plugin 0.2.0)

A clinic books appointments for patients (name, phone and date of birth are required) and hands each patient a personal link. Before the visit the patient opens it on a phone, photographs a CCCD (or types a passport or other document), answers the allergy, medicine and reason questions, and consents. A child under 14 on the visit date is filled in by a parent (name and phone) instead. Staff read the form on the appointment and can apply the corrected details to the patient record. The page is the same `guest-web/` container as hotel check-in, served at `https://nhakhoa.mathisterben.org`.

**It ships switched off.** `dental.public.enabled` defaults to `false`: every dental public endpoint answers 404 and staff link creation answers `409 DENTAL_PUBLIC_DISABLED`. Patients, appointments and the staff screens' API work while it is off.

**Switch-on checklist** (do all of it before the first real patient):

1. A clinic exists (name for `DENTAL_DISPLAY_NAME`, link base for `DENTAL_GUEST_BASE_URL`, default `https://nhakhoa.mathisterben.org`).
2. Legal sign-off from Mathisterben on the consent text (`guest-web/src/dental`, vi/en, marked `TODO(legal)`) and on record retention (forms are kept; see below).
3. `DENTAL_FIELD_KEY` set on the server: `openssl rand -base64 32` (base64 of 32 bytes). The plugin refuses to start with the flag on and no key. Back the key up with the database: without it stored answers cannot be read, and rotating it needs a re-encryption step that does not exist yet.
4. A Dentist role carrying `dental.previsit.read` (and the appointment permissions) assigned to the staff who see health answers; admins get all five keys on first load and must log in again.
5. `DENTAL_PUBLIC_ENABLED=true` on the server (property `dental.public.enabled`). **Do not set `DENTAL_PUBLIC_ENABLED=true` until step 2 (legal sign-off) is done.**
6. The guest-web container needs `HOTEL_HOST` (default `checkin.mathisterben.org`) and `DENTAL_HOST` (default `nhakhoa.mathisterben.org`); any other Host gets 404 for everything. Renaming `DENTAL_HOST` also needs the hard-coded `window.location.hostname.startsWith("nhakhoa.")` check in `guest-web/src/App.tsx` changed (it picks the dental flow when the link has no `#d/` yet).
7. The network path is Cloudflare Tunnel public hostname `nhakhoa.mathisterben.org` to `http://10.0.0.11:80` (Nginx Proxy Manager), whose proxy host for it forwards to `10.0.0.7:30084` (the guest-web NodePort). NPM must forward the original Host header (it does by default): Host now selects the site, so a rewritten Host gets 404. Set guest-web `REAL_IP_FROM=10.0.0.11/32` (NPM's address) and `externalTrafficPolicy: Local` on the guest-web Service (Tailscale clients also appear as 10.0.0.11: known, accepted).
8. Cloudflare: a cache bypass rule for `/api/*` on that hostname, and Rocket Loader, Email Obfuscation and Web Analytics turned off (they rewrite or inject scripts and break the page's CSP).

Check afterwards that `https://nhakhoa.mathisterben.org/api/v1/plugins/hotel/public/checkin` is 404 and that a link made for a booked appointment opens.

**Staff endpoints** (all under `/api/v1/plugins/dental`):

| Endpoint | Permission |
|---|---|
| `GET /patients?phone=...` or `?q=...`, `POST /patients`, `PUT /patients/{id}` (`If-Match`) | `dental.patients.read` (search), `dental.patients.write` |
| `POST /appointments` (an existing patient or an inline `newPatient`), `PATCH /appointments/{id}` (reschedule, `If-Match`), `POST .../cancel`, `.../arrive`, `.../no-show` | `dental.appointments.write` |
| `GET /appointments?date=YYYY-MM-DD`, `GET /appointments/{id}` | `dental.appointments.read` |
| `POST|DELETE /appointments/{id}/visit-link` (the URL is shown once) | `dental.appointments.write` |
| `GET /appointments/{id}/visit-link` (status) | `dental.appointments.read` |
| `GET /appointments/{id}/previsit`, `GET .../previsit/id-scan` | `dental.previsit.read` |
| apply the form to the patient record | `dental.patients.write` AND `dental.previsit.read` |

The `+` in a phone query must be sent as `%2B` (`?phone=%2B84912345678`): a raw `+` is decoded as a space. Only a `BOOKED` appointment can be rescheduled, cancelled, marked arrived, given a link or receive a form. A link expires at 23:59 clinic time (`Asia/Ho_Chi_Minh`) on the appointment date, the token travels in the `X-Visit-Token` header and in the `#d/<token>` fragment, and every bad token gets the same 404.

**Stored data and audit:**

- Encrypted columns (AES-GCM, `IV || ciphertext`, key `DENTAL_FIELD_KEY`): `dental.previsit_form.allergies_enc`, `medicines_enc` and `reason_enc`. Identity details and the CCCD photo are stored as in the hotel plugin (photo downscaled, purged 30 days after upload, hourly).
- Retention: submitted forms are kept; cancelling an appointment deletes its form and photo.
- Audit events: `PATIENT_CREATE`, `PATIENT_UPDATE`, `APPOINTMENT_BOOK`, `APPOINTMENT_RESCHEDULE`, `APPOINTMENT_CANCEL`, `APPOINTMENT_ARRIVE`, `APPOINTMENT_NO_SHOW`, `VISIT_LINK_CREATE`, `VISIT_LINK_REVOKE` (these exact names; not `DENTAL_LINK_*`), `PREVISIT_SUBMIT`, `PREVISIT_VIEW` (every read of a form), `PREVISIT_PHOTO_VIEW`, `PREVISIT_PREVIOUS_VIEW` (patient-side, no user: a date-of-birth match; after-JSON only `{"sourceAppointmentId": ...}`), `PREVISIT_CHECK_LOCKED` (patient-side, no user: the 5th wrong date), `ID_SCAN_UPLOAD`, `ID_SCAN_PURGE`. No identity or health value reaches the audit log, the logs, the change feed or an error message.
- Previous answers: a returning patient can reuse earlier allergy and medicine answers after confirming their date of birth against the patient record; the visit reason is returned only from this appointment's own form, never from an earlier visit; 5 wrong attempts per link lock that check.

**Host routing in guest-web:** one nginx `server` per host. `HOTEL_HOST` (exact name, no wildcard) proxies only `/api/v1/plugins/hotel/public/`; `DENTAL_HOST` (exact name) proxies only `/api/v1/plugins/dental/public/`; any other Host is a 404 even for `/`, except `/healthz` (answers 200 with any Host; point the k8s readiness/liveness probe at it, not at `/`: the pod IP is an unknown Host). The two names must differ (compared lowercased). Both share the same hardening (normalised-path proxy, `;`/`%3b`/`%5c` guard, explicit `X-Guest-Proxy-Secret` and `X-Client-IP`, 11 MB body limit, security headers on every response). `scripts/smoke-guest-checkin.sh` covers both paths and the cross-host 404s.

### Dental online booking (dental 0.2.0)

A patient opens `https://nhakhoa.mathisterben.org/dat-lich`, picks a free time, enters name, phone, date of birth, a reason and an optional note, and consents (notice version `booking-2026-11`). That creates a `PENDING` booking request that holds the slot; it is **not** an appointment. Staff confirm it (which books a `BOOKED` appointment) or decline it on the desktop; the clinic then calls or messages the patient on Zalo. Unconfirmed requests expire after their start time (hourly upkeep). Staff do this under Nha khoa > Yêu cầu đặt lịch (inbox, confirm with "Book anyway" when the slot is full, decline); the same actions are also available through the API.

**It ships switched off.** The public booking endpoints work only when **both** `DENTAL_PUBLIC_ENABLED` and `DENTAL_BOOKING_ENABLED` are true; otherwise they answer 404 (and `/dat-lich` shows "please call the clinic"). Settings are read at plugin start; an invalid value fails the start and names the setting.

| Setting (env) | Default | Meaning |
|---|---|---|
| `dental.display-phone` (`DENTAL_DISPLAY_PHONE`) | empty | Clinic number the "please call the clinic" screens show as a `tel:` link (`clinicPhone` of the slots answer; null when empty) |
| `dental.booking.enabled` (`DENTAL_BOOKING_ENABLED`) | `false` | Public booking works only when this and `dental.public.enabled` are true |
| `dental.booking.hours` (`DENTAL_BOOKING_HOURS`) | `MON-FRI 08:00-12:00,13:30-19:00;SAT 08:00-12:00` | Weekly opening hours in clinic time (`Asia/Ho_Chi_Minh`); groups of day or day range plus `HH:mm-HH:mm` ranges; unlisted days closed |
| `dental.booking.closed-dates` (`DENTAL_BOOKING_CLOSED_DATES`) | empty | Comma-separated ISO dates (holidays) |
| `dental.booking.slot-minutes` | `30` | Slot length; also the request length and default appointment length |
| `dental.booking.chairs` | `1` | How many appointments may overlap one slot |
| `dental.booking.horizon-days` | `14` | How far ahead patients may book, counting today |
| `dental.booking.lead-minutes` | `120` | Earliest bookable slot is now plus this |
| `dental.booking.max-per-client-per-day` | `5` | Requests per client key per clinic day (`429 DENTAL_BOOKING_LIMIT`) |
| `dental.booking.max-pending-total` | `100` | Clinic-wide cap on pending requests (`409 DENTAL_BOOKING_FULL`: the page says "please call") |

Only the rows with an env var can be set that way; set the others as `dental.booking.*` properties. A slot is free when fewer than `chairs` `BOOKED` appointments and future `PENDING` requests overlap it. Creating or confirming a request, and staff booking or rescheduling, take one advisory lock; staff booking does not enforce capacity (phone double-booking is allowed), patient requests and the confirm step do.

**Public API** (under `/api/v1/plugins/dental/public`, behind both switches, no token):

- `GET /booking/slots` returns `{ slotMinutes, noticeVersion, clinicName, clinicPhone, days: [{ date, slots: ["08:00", ...] }] }`: only days with a free slot, times only, never counts.
- `POST /booking/requests` takes `{ fullName, phone, dateOfBirth, reasonCode, note?, startsAt, consent: true, noticeVersion, website }` and answers `201 { reference, startsAt }`. `startsAt` must be a currently free slot. Errors: `400 DENTAL_INVALID_FORM` (names the field), `409 DENTAL_NOTICE_CHANGED`, `409 DENTAL_SLOT_TAKEN`, `409 DENTAL_BOOKING_FULL`, `429 DENTAL_BOOKING_LIMIT`.
- `website` is a honeypot: when filled, the server answers like a success (201, random reference, never stored).
- Security rulings: there is **no per-phone cap** (an error for a capped phone would let anyone learn that a number has pending dental requests; the per-client and total caps bound abuse). The client key (trusted proxy `X-Client-IP`, or the remote address) is stored only as a keyed HMAC-SHA256, keyed from `DENTAL_FIELD_KEY`, never a plain hash (an IPv4 address can be reversed by trying them all). The 60-per-minute public rate limit still applies.

**Staff API** (under `/api/v1/plugins/dental`; new keys `dental.bookings.read` and `dental.bookings.write`, granted to admin on load, so admins must log in again):

| Endpoint | Permission |
|---|---|
| `GET /booking-requests?status=PENDING&from=&to=` (never includes the note) | `dental.bookings.read` |
| `GET /booking-requests/{id}` (with `matches`: patients with the same phone; the decrypted note only with `dental.previsit.read`, audited `BOOKING_NOTE_VIEW`) | `dental.bookings.read` |
| `POST /booking-requests/{id}/confirm` (`If-Match`; body `{ patientId?, startsAt?, durationMinutes?, dentist?, override? }`; creates the patient if no `patientId`; `409 DENTAL_SLOT_FULL` unless `override`; `409 DENTAL_REQUEST_CLOSED` when not pending) | `dental.bookings.write` AND `dental.appointments.write` |
| `POST /booking-requests/{id}/decline` (`If-Match`; body `{ reason? }` up to 200 characters) | `dental.bookings.write` |

Audit events: `BOOKING_REQUEST_CONFIRM`, `BOOKING_REQUEST_DECLINE`, `BOOKING_NOTE_VIEW`. Booking requests are not in the sync change feed.

**Switch-on checklist** (on top of the pre-visit one above; the pre-visit steps, `DENTAL_FIELD_KEY` included, apply first):

1. Legal check of the consent notice `booking-2026-11` (`guest-web/src/dental`, same sign-off as the other notices).
2. Review `DENTAL_BOOKING_HOURS`, `DENTAL_BOOKING_CLOSED_DATES` (holidays) and `dental.booking.chairs` against the real clinic.
3. A role with `dental.bookings.read` / `dental.bookings.write` (and `dental.appointments.write` to confirm) for the staff who handle requests.
4. Set `DENTAL_DISPLAY_PHONE` so the call-the-clinic screens (no free days, request limit, online booking full) show a number.
5. `DENTAL_BOOKING_ENABLED=true` together with `DENTAL_PUBLIC_ENABLED=true`. **Not before steps 1 and 2.**

Check afterwards that `https://nhakhoa.mathisterben.org/dat-lich` loads and shows free times. `scripts/smoke-guest-checkin.sh` checks that, while the switch is off, the booking paths are 404 through nginx (dental and hotel hosts) and directly on the server, and that `/dat-lich` is the SPA.

**If the calendar is flooded** (abuse): set `DENTAL_BOOKING_ENABLED` to false and restart, then decline the junk requests through the staff API, or with a reviewed SQL update setting `status = 'DECLINED'` and `decided_at = now()`, `version = version + 1` on `dental.booking_request`.

## License

Private — all rights reserved.
