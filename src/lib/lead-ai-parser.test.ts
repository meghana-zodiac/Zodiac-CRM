import { describe, expect, it, vi } from "vitest";
import { LEAD_AI_MODEL, validateLeadExtraction } from "./lead-ai-parser";
import { extractWithFlint } from "./lead-ai-parser.server";

describe("AI lead extraction boundary", () => {
  it("keeps two contacts separate, accepts Email 2 and removes ownership instructions", () => {
    const result = validateLeadExtraction(
      JSON.stringify({
        leads: [
          {
            company_name: "Aurora",
            contact_name: "Priya",
            phone: "90000 10001",
            email: "priya@example.com",
            email_2: "p2@example.com",
            owner_name: "Admin",
          },
          {
            company_name: "Aurora",
            contact_name: "Rohan",
            phone: "9000010002",
            email: "rohan@example.com",
          },
        ],
        warnings: ["Review roles"],
      }),
      "Aurora Priya 9000010001 priya@example.com p2@example.com Rohan 9000010002 rohan@example.com",
    );
    expect(result.leads).toHaveLength(2);
    expect(result.leads[0]).toEqual({
      company_name: "Aurora",
      contact_name: "Priya",
      phone: "90000 10001",
      email: "priya@example.com",
      email_2: "p2@example.com",
    });
    expect(result.leads[1]?.contact_name).toBe("Rohan");
  });
  it("omits invented contact details and unsupported statuses", () => {
    const result = validateLeadExtraction(
      JSON.stringify({
        leads: [
          {
            phone: "9999999999",
            email: "invented@example.com",
            call_status: "Converted / Closed",
            priority: "Urgent",
            contact_name: "Priya",
          },
        ],
        warnings: [],
      }),
      "Priya, HR, Aurora",
    );
    expect(result.leads).toEqual([{ contact_name: "Priya" }]);
    expect(result.warnings).toHaveLength(4);
  });
  it("rejects malformed and oversized responses rather than partially applying", () => {
    expect(() => validateLeadExtraction('{"leads":[{"phone":123}]}', "test")).toThrow();
    expect(() =>
      validateLeadExtraction(
        JSON.stringify({ leads: Array(21).fill({ contact_name: "a" }), warnings: [] }),
        "a",
      ),
    ).toThrow();
  });
  it("never calls the provider without a key or with oversized input", async () => {
    const request = vi.fn();
    expect((await extractWithFlint("Priya", undefined, request)).ok).toBe(false);
    expect((await extractWithFlint("a".repeat(12001), "test-key", request)).ok).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });
  it("pins the free model, caps all token/request prices at zero and leaves reasoning enabled", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify({ leads: [{ contact_name: "Priya" }], warnings: [] }),
              },
            },
          ],
        }),
      ),
    );
    expect((await extractWithFlint("Priya", "test-key", request)).ok).toBe(true);
    const payload = JSON.parse(request.mock.calls[0]![1].body);
    expect(payload.model).toBe(LEAD_AI_MODEL);
    expect(payload.provider).toEqual({
      allow_fallbacks: false,
      max_price: { prompt: 0, completion: 0, request: 0 },
    });
    expect(payload.models).toBeUndefined();
    expect(payload.reasoning).toBeUndefined();
  });
  it("does not retry 429 or expose provider bodies, keys or pasted text", async () => {
    const request = vi
      .fn()
      .mockResolvedValue(new Response("private-provider-body test-key Priya", { status: 429 }));
    const result = await extractWithFlint("Priya", "test-key", request);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/private-provider-body|test-key|Priya/);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("rejects truncated completions and embedded provider errors", async () => {
    for (const body of [
      { choices: [{ finish_reason: "length", message: { content: "{}" } }] },
      { error: { message: "private" } },
    ]) {
      const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(body)));
      expect((await extractWithFlint("Priya", "test-key", request)).ok).toBe(false);
    }
  });
});
