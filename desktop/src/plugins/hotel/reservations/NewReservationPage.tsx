import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { ApiError } from "@/api/client";
import { describeError } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatVnd } from "@/lib/format/currency";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { GuestForm, type GuestFormErrors } from "../guests/GuestForm";
import { useAvailability, useCreateReservationMutation, useGuests } from "../hooks";
import { roomTypeName } from "../rooms/roomTypeName";
import { addDays, displayDate, hotelBusinessToday } from "../today";
import type {
  AvailabilityQuery,
  BookingSource,
  CreateReservationRequest,
  GuestRequest,
  GuestView,
  OtaChannel,
} from "../types";

type Step = 1 | 2 | 3 | 4;

const SEARCH_DEBOUNCE_MS = 300;
const SOURCES: BookingSource[] = ["WALK_IN", "PHONE", "OTA", "OTHER"];
const CHANNELS: OtaChannel[] = ["BOOKING_COM", "AGODA", "TRIP_COM", "EXPEDIA", "TRAVELOKA", "OTHER"];
const EMPTY_GUEST: GuestRequest = { fullName: "", phone: "", email: "" };
const GUEST_FIELDS = ["fullName", "phone", "email"] as const;
/** The server's "someone booked or took this room out meanwhile" codes (both 409). */
const ROOM_GONE_CODES = ["HOTEL_ROOM_UNAVAILABLE", "HOTEL_ROOM_NOT_BOOKABLE"];

interface PickedRoom {
  id: string;
  number: string;
}

/** The name of a guest field in a server field path such as "newGuest.phone". */
function guestFieldOf(err: unknown): (typeof GUEST_FIELDS)[number] | null {
  if (!(err instanceof ApiError) || !err.field) return null;
  const last = err.field.split(".").pop();
  return GUEST_FIELDS.find((f) => f === last) ?? null;
}

export function NewReservationPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateReservationMutation();

  const [step, setStep] = useState<Step>(1);
  // Step 1
  // A walk-in at 01:00 books the night that is still running: the business date (06:00 cutoff), as the server sees it.
  const [checkIn, setCheckIn] = useState(() => hotelBusinessToday());
  const [checkOut, setCheckOut] = useState(() => addDays(hotelBusinessToday(), 1));
  const [adults, setAdults] = useState("1");
  const [dateError, setDateError] = useState<string | null>(null);
  const [query, setQuery] = useState<AvailabilityQuery | null>(null);
  // Step 2
  const [room, setRoom] = useState<PickedRoom | null>(null);
  const [roomError, setRoomError] = useState<unknown>(null);
  // Step 3
  const [newGuestMode, setNewGuestMode] = useState(false);
  const [guest, setGuest] = useState<GuestView | null>(null);
  const [newGuest, setNewGuest] = useState<GuestRequest>(EMPTY_GUEST);
  const [guestErrors, setGuestErrors] = useState<GuestFormErrors>({});
  // Step 4
  const [source, setSource] = useState<BookingSource>("WALK_IN");
  const [channel, setChannel] = useState<OtaChannel | "">("");
  const [otaReference, setOtaReference] = useState("");
  const [notes, setNotes] = useState("");
  const [channelError, setChannelError] = useState(false);
  const [submitError, setSubmitError] = useState<unknown>(null);

  const availability = useAvailability(query);
  // A double click lands twice before isPending re-renders the button disabled: this guard sees it at once.
  const submitting = useRef(false);

  const searchDates = () => {
    const n = Number(adults);
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setDateError(t("hotel.newReservation.invalidDates"));
      return;
    }
    if (!Number.isInteger(n) || n < 1) {
      setDateError(t("hotel.newReservation.invalidAdults"));
      return;
    }
    setDateError(null);
    setRoom(null);
    setRoomError(null);
    setQuery({ checkIn, checkOut, adults: n });
    setStep(2);
  };

  const nextFromGuest = () => {
    if (newGuestMode) {
      const errs: GuestFormErrors = {};
      if (!newGuest.fullName.trim()) errs.fullName = t("hotel.guests.required");
      if (!newGuest.phone.trim()) errs.phone = t("hotel.guests.required");
      setGuestErrors(errs);
      if (Object.keys(errs).length > 0) return;
    } else if (!guest) {
      return;
    }
    setGuestErrors({});
    setStep(4);
  };

  const submit = async () => {
    if (!query || !room || submitting.current) return;
    if (source === "OTA" && !channel) {
      setChannelError(true);
      return;
    }
    setChannelError(false);
    setSubmitError(null);
    const body: CreateReservationRequest = {
      roomId: room.id,
      checkIn: query.checkIn,
      checkOut: query.checkOut,
      adults: query.adults,
      notes: notes.trim() || null,
      source,
      otaChannel: source === "OTA" ? (channel as OtaChannel) : null,
      otaReference: otaReference.trim() || null,
      ...(newGuestMode
        ? {
            newGuest: {
              fullName: newGuest.fullName.trim(),
              phone: newGuest.phone.trim(),
              email: newGuest.email?.trim() ? newGuest.email.trim() : null,
            },
          }
        : { guestId: guest?.id }),
    };
    submitting.current = true;
    try {
      const created = await create.mutateAsync(body);
      navigate(`/hotel/reservations/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code && ROOM_GONE_CODES.includes(err.code)) {
        // Someone else got the room: back to the room list, freshly loaded.
        setRoom(null);
        setRoomError(err);
        setStep(2);
        void availability.refetch();
        return;
      }
      const field = guestFieldOf(err);
      if (newGuestMode && field) {
        setGuestErrors({ [field]: describeError(err, t) });
        setStep(3);
        return;
      }
      setSubmitError(err);
    } finally {
      submitting.current = false;
    }
  };

  const steps = ["stepDates", "stepRoom", "stepGuest", "stepDetails"] as const;

  return (
    <div className="grid max-w-3xl gap-4 p-6">
      <h1 className="text-xl font-semibold">{t("hotel.newReservation.title")}</h1>
      <ol className="text-muted-foreground flex flex-wrap gap-4 text-sm">
        {steps.map((s, i) => (
          <li key={s} aria-current={step === i + 1 ? "step" : undefined} className={step === i + 1 ? "text-foreground font-medium" : ""}>
            {i + 1}. {t(`hotel.newReservation.${s}`)}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-end gap-4">
            <div className="grid gap-1">
              <Label htmlFor="nr-check-in">{t("hotel.newReservation.checkIn")}</Label>
              <Input id="nr-check-in" type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="w-44" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="nr-check-out">{t("hotel.newReservation.checkOut")}</Label>
              <Input id="nr-check-out" type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="w-44" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="nr-adults">{t("hotel.newReservation.adults")}</Label>
              <Input id="nr-adults" type="number" min={1} value={adults} onChange={(e) => setAdults(e.target.value)} className="w-24" />
            </div>
          </div>
          {dateError && (
            <p role="alert" className="text-destructive text-sm">
              {dateError}
            </p>
          )}
          <div>
            <Button type="button" onClick={searchDates}>
              {t("hotel.newReservation.search")}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-3">
          {roomError != null && <ErrorNotice error={roomError} />}
          <StaleDataNotice query={availability} />
          {failedWithoutData(availability) ? (
            <ErrorNotice error={availability.error} onReload={() => void availability.refetch()} />
          ) : availability.isLoading ? (
            <div role="status" className="text-muted-foreground text-sm">
              {t("common.loading")}
            </div>
          ) : (availability.data?.roomTypes ?? []).every((rt) => rt.rooms.length === 0) ? (
            <p className="text-muted-foreground text-sm">{t("hotel.newReservation.noRooms")}</p>
          ) : (
            (availability.data?.roomTypes ?? [])
              .filter((rt) => rt.rooms.length > 0)
              .map((rt) => (
                <section key={rt.roomTypeId} className="grid gap-2 rounded-md border p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-medium">{roomTypeName(rt, i18n.language)}</h2>
                    <span className="text-muted-foreground text-sm">
                      {t("hotel.newReservation.perNight", { rate: formatVnd(rt.nightlyRateGrossVnd) })}
                      {" · "}
                      {t("hotel.newReservation.nightsTotal", {
                        nights: availability.data?.nights ?? 0,
                        total: formatVnd(rt.totalGrossVnd),
                      })}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {rt.rooms.map((r) => (
                      <Button
                        key={r.id}
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setRoom({ id: r.id, number: r.number });
                          setRoomError(null);
                          setStep(3);
                        }}
                      >
                        {t("hotel.newReservation.room", { number: r.number })}
                      </Button>
                    ))}
                  </div>
                </section>
              ))
          )}
          <div>
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              {t("hotel.newReservation.back")}
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="grid gap-3">
          <div className="flex gap-2">
            <Button type="button" variant={newGuestMode ? "outline" : "default"} onClick={() => setNewGuestMode(false)}>
              {t("hotel.newReservation.existingGuest")}
            </Button>
            <Button type="button" variant={newGuestMode ? "default" : "outline"} onClick={() => setNewGuestMode(true)}>
              {t("hotel.newReservation.newGuest")}
            </Button>
          </div>
          {newGuestMode ? (
            <GuestForm value={newGuest} onChange={setNewGuest} errors={guestErrors} idPrefix="nr-guest" />
          ) : (
            <GuestPicker selected={guest} onSelect={setGuest} />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(2)}>
              {t("hotel.newReservation.back")}
            </Button>
            <Button type="button" onClick={nextFromGuest} disabled={!newGuestMode && !guest}>
              {t("hotel.newReservation.next")}
            </Button>
          </div>
        </div>
      )}

      {step === 4 && query && room && (
        <div className="grid gap-3">
          <p className="text-sm">
            {t("hotel.newReservation.summary", {
              room: room.number,
              checkIn: displayDate(query.checkIn),
              checkOut: displayDate(query.checkOut),
            })}
          </p>
          {submitError != null && <ErrorNotice error={submitError} />}
          <div className="grid gap-1">
            <Label htmlFor="nr-source">{t("hotel.newReservation.source")}</Label>
            <Select
              id="nr-source"
              value={source}
              onChange={(e) => {
                setSource(e.target.value as BookingSource);
                setChannelError(false);
              }}
            >
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {t(`hotel.newReservation.sources.${s}`)}
                </option>
              ))}
            </Select>
          </div>
          {source === "OTA" && (
            <div className="grid gap-1">
              <Label htmlFor="nr-channel">{t("hotel.newReservation.otaChannel")}</Label>
              <Select
                id="nr-channel"
                value={channel}
                aria-invalid={channelError}
                onChange={(e) => {
                  setChannel(e.target.value as OtaChannel | "");
                  setChannelError(false);
                }}
              >
                <option value="">{t("hotel.newReservation.choose")}</option>
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {t(`hotel.newReservation.channels.${c}`)}
                  </option>
                ))}
              </Select>
              {channelError && <p className="text-destructive text-xs">{t("hotel.newReservation.otaChannelRequired")}</p>}
            </div>
          )}
          <div className="grid gap-1">
            <Label htmlFor="nr-ota-ref">{t("hotel.newReservation.otaReference")}</Label>
            <Input id="nr-ota-ref" maxLength={64} value={otaReference} onChange={(e) => setOtaReference(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="nr-notes">{t("hotel.newReservation.notes")}</Label>
            <Textarea id="nr-notes" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(3)}>
              {t("hotel.newReservation.back")}
            </Button>
            <Button type="button" onClick={() => void submit()} disabled={create.isPending}>
              {create.isPending ? t("hotel.newReservation.creating") : t("hotel.newReservation.create")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function GuestPicker({ selected, onSelect }: { selected: GuestView | null; onSelect: (g: GuestView) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const guests = useGuests(q);

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [text]);

  return (
    <div className="grid gap-2">
      <Input
        type="search"
        value={text}
        placeholder={t("hotel.guests.searchPlaceholder")}
        aria-label={t("hotel.newReservation.searchGuest")}
        onChange={(e) => setText(e.target.value)}
        className="max-w-sm"
      />
      <StaleDataNotice query={guests} />
      {failedWithoutData(guests) ? (
        <ErrorNotice error={guests.error} onReload={() => void guests.refetch()} />
      ) : guests.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">
          {t("common.loading")}
        </div>
      ) : (guests.data ?? []).length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("hotel.guests.empty")}</p>
      ) : (
        <ul className="grid gap-1">
          {(guests.data ?? []).map((g) => (
            <li key={g.id}>
              <Button
                type="button"
                variant={selected?.id === g.id ? "default" : "outline"}
                aria-pressed={selected?.id === g.id}
                onClick={() => onSelect(g)}
              >
                {g.fullName}
              </Button>
              <span className="text-muted-foreground ml-2 text-sm">{g.phone}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
