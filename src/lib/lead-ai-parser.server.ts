import {
  LEAD_AI_MODEL,
  LEAD_AI_PROMPT,
  LEAD_AI_FIELD_GUIDANCE,
  validateLeadExtraction,
  type LeadExtraction,
} from "./lead-ai-parser";

export type LeadAIReply =
  { ok: true; result: LeadExtraction } | { ok: false; error: string; code?: string };
/** Only imported inside the authenticated server function. Never expose upstream bodies or keys. */
export async function extractWithFlint(
  text: string,
  key: string | undefined,
  request: typeof fetch = fetch,
): Promise<LeadAIReply> {
  if (!key?.trim())
    return {
      ok: false,
      error:
        "AI parsing is not configured yet. Ask your administrator to connect the server API key, or use basic parsing below.",
    };
  if (!text.trim() || text.length > 12000)
    return { ok: false, error: "Paste between 1 and 12,000 characters." };
  let phase: "request" | "response" | "fields" = "request";
  try {
    const reply = await request("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "Zodiac CRM Lead Parser",
      },
      // Free-provider queueing and mandatory reasoning can exceed one minute.
      signal: AbortSignal.timeout(120000),
      body: JSON.stringify({
        model: LEAD_AI_MODEL,
        provider: { allow_fallbacks: false, max_price: { prompt: 0, completion: 0, request: 0 } },
        temperature: 0,
        max_tokens: 8192,
        // Flint requires reasoning; lower effort for extraction rather than disabling it.
        reasoning: { effort: "low", exclude: true },
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${LEAD_AI_PROMPT}\n${LEAD_AI_FIELD_GUIDANCE}` },
          { role: "user", content: text },
        ],
      }),
    });
    if (!reply.ok)
      return {
        ok: false,
        code:
          reply.status === 429
            ? "RATE_LIMIT"
            : reply.status === 401 || reply.status === 403
              ? "AUTH"
              : "PROVIDER",
        error:
          reply.status === 429
            ? "The free AI model is busy or its limit has been reached. Try again later, or use basic parsing below. Your text has been kept."
            : reply.status === 401 || reply.status === 403
              ? "The AI connection needs attention. Ask your administrator to check the server API key."
              : "AI parsing is temporarily unavailable. Try again later, or use basic parsing below.",
      };
    phase = "response";
    const body = (await reply.json()) as {
      choices?: { finish_reason?: string; message?: { content?: string } }[];
      error?: unknown;
    };
    const choice = body.choices?.[0];
    if (
      body.error ||
      choice?.finish_reason !== "stop" ||
      typeof choice.message?.content !== "string"
    )
      return {
        ok: false,
        code: "INCOMPLETE",
        error:
          "The AI response was incomplete. Use a smaller selection of text and try again. No fields were changed.",
      };
    phase = "fields";
    return { ok: true, result: validateLeadExtraction(choice.message.content, text) };
  } catch (error) {
    const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    return {
      ok: false,
      code: timedOut ? "TIMEOUT" : phase === "request" ? "NETWORK" : "INVALID_RESPONSE",
      error: timedOut
        ? "The free AI model did not finish within two minutes. Your text and fields are kept. Try again later or use basic parsing below."
        : phase === "request"
          ? "The AI service could not be reached. Your text and fields are kept. Try again later or use basic parsing below."
          : "The AI returned details in an invalid format. No fields were changed. Your text is kept; try again or use basic parsing below.",
    };
  }
}
