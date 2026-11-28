import { describe, expect, it } from "vitest";
import { toStartsAt, validateDetails, type DetailsDraft } from "./model";

const ok: DetailsDraft = {
  fullName: "Nguyen Van A",
  phone: "0912345678",
  dateOfBirth: "1990-05-17",
  reasonCode: "CHECKUP",
  note: "",
  consent: true,
  website: "",
};

describe("validateDetails", () => {
  it("accepts a complete draft", () => {
    expect(validateDetails(ok)).toEqual({});
  });

  it("model validates note length and future dob", () => {
    expect(validateDetails({ ...ok, note: "x".repeat(500) }).note).toBeUndefined();
    expect(validateDetails({ ...ok, note: "x".repeat(501) }).note).toBe("booking.err.note");
    expect(validateDetails({ ...ok, dateOfBirth: "2999-01-01" }).dateOfBirth).toBe("booking.err.dob");
    expect(validateDetails({ ...ok, dateOfBirth: "" }).dateOfBirth).toBe("booking.err.dob");
  });

  it("checks name, phone, reason and consent", () => {
    expect(validateDetails({ ...ok, fullName: " A " }).fullName).toBe("booking.err.name");
    expect(validateDetails({ ...ok, fullName: "a".repeat(201) }).fullName).toBe("booking.err.name");
    expect(validateDetails({ ...ok, phone: "12345" }).phone).toBe("booking.err.phone");
    expect(validateDetails({ ...ok, reasonCode: "" }).reasonCode).toBe("booking.err.reason");
    expect(validateDetails({ ...ok, consent: false }).consent).toBe("booking.err.consent");
  });
});

describe("toStartsAt", () => {
  it("joins date and time with the clinic offset", () => {
    expect(toStartsAt("2026-12-01", "08:30")).toBe("2026-12-01T08:30:00+07:00");
  });
});
