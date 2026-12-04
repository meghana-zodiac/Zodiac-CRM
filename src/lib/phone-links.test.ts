import { describe, expect, it } from "vitest";
import { whatsappNumber, dialNumbers, telephoneUrl } from "./phone-links";

describe("WhatsApp contact links", () => {
  it.each([
    ["+65 9123 4567", "6591234567"],
    [" +65 6123 4567 ", "6561234567"],
    ["+852 2345 6789", "85223456789"],
    ["+971 50 123 4567", "971501234567"],
    ["0065 9123 4567", "6591234567"],
    ["+91 98765 43210", "919876543210"],
    ["9876543210", "919876543210"],
    ["09876543210", "919876543210"],
  ])("preserves the dialling code for %s", (phone, expected) => {
    expect(whatsappNumber(phone)).toBe(expected);
  });
});

describe("telephone links", () => {
  it.each([
    ["Board: 022-67692500", ["02267692500"]],
    ["Board: 020-66473200 / 020-66473201", ["02066473200", "02066473201"]],
    ["Sanjay=9819652306/ 8976728579", ["9819652306", "8976728579"]],
    ["Board: 079-66212000 Ext:Aarti=558", ["07966212000"]],
    ["+65 9123 4567", ["+6591234567"]],
    ["022- / ext: 35", []],
    ["9876543210;9876543210", ["9876543210"]],
  ])("extracts dialable numbers from %s", (raw, expected) => {
    expect(dialNumbers(raw)).toEqual(expected);
  });
  it("does not concatenate separate numbers or dial labels", () => {
    expect(telephoneUrl("Board: 020-66473200 / 020-66473201")).toBe("tel:02066473200");
    expect(telephoneUrl("Board: unknown")).toBeUndefined();
  });
});
