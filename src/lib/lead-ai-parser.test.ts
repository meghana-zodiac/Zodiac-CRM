import { describe, expect, it, vi } from "vitest";
import { LEAD_AI_MODEL, validateLeadExtraction } from "./lead-ai-parser";
import { extractWithFlint } from "./lead-ai-parser.server";

describe("AI lead extraction boundary", () => {
  const slashSample =
    "98204-55129 / Mumbai / Senior L&D Manager / budget around ₹8,50,000 / Rohan Deshmukh / met at HR summit / rohan.deshmukh@novatechindia.in / NovaTech Solutions Pvt Ltd / high priority / alt mail r.deshmukh.hr@gmail.com / landline 022-28451190 / dob 14/08/1988 / India / IT & Software / second call scheduled next week / 022-66789012";
  it("maps the complete slash-separated regression sample, including numeric budget and Indian DOB", () => {
    const fields = {
      company_name: "NovaTech Solutions Pvt Ltd",
      contact_name: "Rohan Deshmukh",
      designation: "Senior L&D Manager",
      city: "Mumbai",
      country: "India",
      industry: "IT & Software",
      source: "Event",
      estimated_value: 850000,
      age_or_dob: "14/08/1988",
      phone: "98204-55129",
      phone_2: "022-66789012",
      landline: "022-28451190",
      email: "rohan.deshmukh@novatechindia.in",
      email_2: "r.deshmukh.hr@gmail.com",
      priority: "Hot",
      notes: "Met at HR summit. Second call scheduled next week.",
    };
    const result = validateLeadExtraction(
      "```json\n" + JSON.stringify({ leads: [fields] }) + "\n```",
      slashSample,
    );
    expect(result.leads).toEqual([
      { ...fields, estimated_value: "850000", age_or_dob: "1988-08-14" },
    ]);
    expect(result.warnings).toEqual([]);
  });
  it("does not accept an invented budget or an invalid/invented birth date", () => {
    const result = validateLeadExtraction(
      JSON.stringify({
        leads: [{ contact_name: "Rohan", estimated_value: "999000", age_or_dob: "1988-02-31" }],
      }),
      slashSample,
    );
    expect(result.leads).toEqual([{ contact_name: "Rohan" }]);
    expect(result.warnings).toHaveLength(2);
  });
  it("reports timeout separately from malformed AI responses and preserves free-only routing", async () => {
    const timeout = vi.fn().mockRejectedValue(new DOMException("private", "TimeoutError"));
    const malformed = vi.fn().mockResolvedValue(new Response("private invalid JSON"));
    const timedOut = await extractWithFlint(slashSample, "test-key", timeout);
    const invalid = await extractWithFlint(slashSample, "test-key", malformed);
    expect(timedOut).toMatchObject({ ok: false, code: "TIMEOUT" });
    expect(invalid).toMatchObject({ ok: false, code: "INVALID_RESPONSE" });
    expect(JSON.stringify([timedOut, invalid])).not.toContain("private");
    expect(timeout).toHaveBeenCalledTimes(1);
    const signal = timeout.mock.calls[0]![1].signal;
    expect(signal.aborted).toBe(false);
  });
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
    expect(() =>
      validateLeadExtraction('{"leads":[{"phone":{"unexpected":123}}]}', "test"),
    ).toThrow();
    expect(() =>
      validateLeadExtraction(
        JSON.stringify({ leads: Array(21).fill({ contact_name: "a" }), warnings: [] }),
        "a",
      ),
    ).toThrow();
  });
  it("accepts numeric phone output only when its digits occur in the input", () => {
    const result = validateLeadExtraction(
      JSON.stringify({
        leads: [{ contact_name: "Rohan", phone: 9820455129, phone_2: 9000099999 }],
        warnings: null,
      }),
      slashSample,
    );
    expect(result.leads).toEqual([{ contact_name: "Rohan", phone: "9820455129" }]);
    expect(result.warnings).toHaveLength(1);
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
    expect(payload.reasoning).toEqual({ effort: "low", exclude: true });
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
