import { describe, expect, it } from "vitest";
import { DEALER_BUSINESS, DEALER_VOLUME, dealerWhatsAppText, normalizePhone, validateDealer } from "@/lib/dealer";

const valid = {
  name: "Ayşe Yılmaz",
  company: "Yılmaz Saatçilik",
  phone: "0532 123 45 67",
  email: "Ayse@Example.com",
  city: "Sakarya",
  business: DEALER_BUSINESS[1],
  volume: DEALER_VOLUME[1],
  note: "CR2032 ve AG13 ile ilgileniyorum.",
  consent: true,
};

describe("phone numbers", () => {
  it("accepts the usual Turkish spellings and returns one canonical form", () => {
    for (const p of ["0532 123 45 67", "05321234567", "532 123 45 67", "+90 532 123 45 67"]) expect(normalizePhone(p)).toBe("05321234567");
    expect(normalizePhone("0264 123 45 67")).toBe("02641234567"); // landline
  });
  it("rejects numbers that cannot be real", () => {
    for (const p of ["", "12345", "0532 123 45", "abcdefghij", "0132 123 45 67", "+1 202 555 0101"]) expect(normalizePhone(p)).toBeNull();
  });
});

describe("dealer application", () => {
  it("accepts a complete application and tidies it", () => {
    const r = validateDealer({ ...valid, name: "  Ayşe   Yılmaz ", email: " Ayse@Example.com " });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.record.name).toBe("Ayşe Yılmaz");
      expect(r.record.email).toBe("ayse@example.com");
      expect(r.record.phone).toBe("05321234567");
      expect(r.record.source).toBe("bayilik");
      expect(new Date(r.record.createdAt).getTime()).toBeGreaterThan(0);
      expect("consent" in r.record).toBe(false);
    }
  });

  it("names every problem at once", () => {
    const r = validateDealer({ name: "Ali", company: "", phone: "12", email: "nope", city: "", business: "Uzay", volume: "", consent: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["business", "city", "company", "consent", "email", "name", "phone", "volume"]);
  });

  it("requires explicit consent, a surname and listed choices", () => {
    expect(validateDealer({ ...valid, consent: "true" }).ok).toBe(false);
    expect(validateDealer({ ...valid, name: "Ayşe" }).ok).toBe(false);
    expect(validateDealer({ ...valid, business: "başka" }).ok).toBe(false);
  });

  it("copes with anything a client may send", () => {
    for (const bad of [null, undefined, 5, "x", [], { name: 1, company: {}, phone: [] }]) expect(validateDealer(bad).ok).toBe(false);
    const long = validateDealer({ ...valid, note: "x".repeat(5000), company: "y".repeat(500) });
    expect(long.ok).toBe(true);
    if (long.ok) {
      expect(long.record.note.length).toBe(800);
      expect(long.record.company.length).toBe(100);
    }
  });

  it("builds a WhatsApp message with the applicant's details", () => {
    const text = dealerWhatsAppText({ ...valid, phone: "05321234567" });
    for (const part of ["Yılmaz Saatçilik", "Sakarya", "05321234567", DEALER_VOLUME[1]]) expect(text).toContain(part);
  });
});
