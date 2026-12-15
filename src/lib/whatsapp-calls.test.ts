import { describe, expect, it } from "vitest";
import { whatsappCallNumber } from "./whatsapp-calls";
describe("WhatsApp call numbers", () => {
  it.each([
    ["+44 20 7946 0123", "United Kingdom", "442079460123"],
    ["+1 415 555 0123", "United States", "14155550123"],
    ["0044 20 7946 0123", "United Kingdom", "442079460123"],
    ["9876543210", "India", "919876543210"],
    ["+91 98765 43210", "India", "919876543210"],
  ])("keeps the correct country code for %s", (input, country, expected) => {
    expect(whatsappCallNumber(input, country)).toBe(expected);
  });
  it("does not silently add India's prefix to an international lead's local number", () => {
    expect(whatsappCallNumber("4155550123", "United States")).toBeNull();
    expect(whatsappCallNumber("02079460123", "United Kingdom")).toBeNull();
  });
  it("does not turn empty or invalid contact text into a call link", () => {
    expect(whatsappCallNumber("No phone")).toBeNull();
    expect(whatsappCallNumber("123")).toBeNull();
  });
});
