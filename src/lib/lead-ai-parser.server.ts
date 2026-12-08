import {
  LEAD_AI_MODEL,
  LEAD_AI_PROMPT,
  validateLeadExtraction,
  type LeadExtraction,
} from "./lead-ai-parser";

export type LeadAIReply = { ok: true; result: LeadExtraction } | { ok: false; error: string };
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
  try {
    const reply = await request("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "Zodiac CRM Lead Parser",
      },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model: LEAD_AI_MODEL,
        provider: { allow_fallbacks: false, max_price: { prompt: 0, completion: 0, request: 0 } },
        temperature: 0,
        max_tokens: 8192,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: LEAD_AI_PROMPT },
          { role: "user", content: text },
        ],
      }),
    });
    if (!reply.ok)
      return {
        ok: false,
        error:
          reply.status === 429
            ? "The free AI model is busy or its limit has been reached. Try again later, or use basic parsing below. Your text has been kept."
            : reply.status === 401 || reply.status === 403
              ? "The AI connection needs attention. Ask your administrator to check the server API key."
              : "AI parsing is temporarily unavailable. Try again later, or use basic parsing below.",
      };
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
        error:
          "The AI response was incomplete. Use a smaller selection of text and try again. No fields were changed.",
      };
    return { ok: true, result: validateLeadExtraction(choice.message.content, text) };
  } catch {
    return {
      ok: false,
      error:
        "AI parsing timed out or returned an unreadable response. Your text is kept; try again or use basic parsing below.",
    };
  }
}
