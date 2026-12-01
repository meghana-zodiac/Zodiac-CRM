import type { CallUpdateInput, ReviewCall } from "./call-updates";

export type CallDraft = {
  call: Omit<ReviewCall, "attempt" | "activity"> & { relatedId?: string; relatedType?: string };
  input: CallUpdateInput;
  updatedAt: number;
};
const key = (userId: string) => `zodiac-crm.call-drafts.v1.${userId}`;
export function readCallDrafts(userId: string): CallDraft[] {
  if (!userId || typeof window === "undefined") return [];
  try {
    const rows: unknown = JSON.parse(window.localStorage.getItem(key(userId)) || "[]");
    if (!Array.isArray(rows)) return [];
    return rows.filter((d): d is CallDraft =>
      Boolean(
        d &&
        typeof d === "object" &&
        typeof d.call?.id === "string" &&
        typeof d.call?.phone === "string" &&
        typeof d.call?.startedAt === "number" &&
        typeof d.input?.notes === "string" &&
        typeof d.input?.followUpId === "string" &&
        typeof d.updatedAt === "number",
      ),
    );
  } catch {
    return [];
  }
}
export function writeCallDraft(userId: string, call: ReviewCall, input: CallUpdateInput) {
  if (!userId || typeof window === "undefined") return false;
  const relatedId = call.attempt?.relatedId ?? call.relatedId ?? call.activity?.related_to_id;
  const relatedType =
    call.attempt?.relatedType ?? call.relatedType ?? call.activity?.related_to_type;
  const draft: CallDraft = {
    call: {
      id: call.id,
      phone: call.phone,
      startedAt: call.startedAt,
      ...(call.returnedAt !== undefined ? { returnedAt: call.returnedAt } : {}),
      ...(relatedId ? { relatedId } : {}),
      ...(relatedType ? { relatedType } : {}),
    },
    input,
    updatedAt: Date.now(),
  };
  try {
    const drafts = readCallDrafts(userId).filter((d) => d.call.id !== call.id);
    window.localStorage.setItem(key(userId), JSON.stringify([draft, ...drafts]));
    window.dispatchEvent(new Event("zodiac-call-drafts"));
    return true;
  } catch {
    return false;
  }
}
export function removeCallDraft(userId: string, callId: string) {
  if (!userId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      key(userId),
      JSON.stringify(readCallDrafts(userId).filter((d) => d.call.id !== callId)),
    );
    window.dispatchEvent(new Event("zodiac-call-drafts"));
  } catch {
    /* Retain the draft if browser storage is unavailable. */
  }
}
