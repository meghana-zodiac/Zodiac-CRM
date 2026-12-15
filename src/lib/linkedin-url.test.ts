import { describe, expect, it } from "vitest";
import { linkedinUrl, validateLinkedInUrl } from "./linkedin-url";
describe("LinkedIn URLs", () => {
  it.each([
    ["linkedin.com/in/priya-hr", "https://linkedin.com/in/priya-hr"],
    ["www.linkedin.com/in/priya-hr", "https://www.linkedin.com/in/priya-hr"],
    ["http://in.linkedin.com/in/priya-hr", "https://in.linkedin.com/in/priya-hr"],
  ])("normalizes %s", (raw, expected) => expect(validateLinkedInUrl(raw)).toBe(expected));
  it.each([
    "javascript:alert(1)",
    "https://linkedin.com.evil.example/in/test",
    "https://example.com",
    "https://user:password@linkedin.com/in/test",
    "https://linkedin.com:8080/in/test",
  ])("rejects unsafe or unrelated links: %s", (raw) => {
    expect(linkedinUrl(raw)).toBeNull();
    expect(() => validateLinkedInUrl(raw)).toThrow("linkedin.com");
  });
  it("keeps the field optional", () => {
    expect(validateLinkedInUrl("")).toBeNull();
    expect(linkedinUrl(null)).toBeNull();
  });
});
