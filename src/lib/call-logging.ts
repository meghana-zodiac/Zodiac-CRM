import { supabase } from "@/integrations/supabase/client";

export type CallChoice = {
  phone: string;
  relatedId?: string;
  relatedType?: string;
  country?: string;
};

export type CallLogAttempt = {
  id: string;
  phone: string;
  startedAt: number;
  leftAppAt?: number;
  device: "Mobile" | "Desktop";
  channel?: "phone" | "whatsapp";
  relatedId?: string;
  relatedType?: string;
  save: () => Promise<void>;
};

// Associate the capture-phase log with the contact button's React click event.
const attempts = new WeakMap<Event, CallLogAttempt>();

export function callLogForEvent(event: Event) {
  return attempts.get(event);
}

export function createCallLogAttempt(
  phone: string,
  userAgent: string,
  channel: "phone" | "whatsapp" = "phone",
): CallLogAttempt {
  let saving: Promise<void> | undefined;
  const attempt: CallLogAttempt = {
    id: crypto.randomUUID(),
    phone,
    channel,
    startedAt: Date.now(),
    device: /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ? "Mobile" : "Desktop",
    save: () => {
      // Share an in-flight/successful write; retry failed writes with the same ID.
      saving ??= persist().catch((error: unknown) => {
        saving = undefined;
        throw error;
      });
      return saving;
    },
  };

  async function persist() {
    const { data, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!data.user) throw new Error("Sign in to save the call log.");
    const { data: member } = await supabase
      .from("bd_team_members")
      .select("display_name")
      .eq("id", data.user.id)
      .maybeSingle();
    const metadata = data.user.user_metadata;
    const repName =
      member?.display_name ||
      (typeof metadata?.["full_name"] === "string" && metadata["full_name"]) ||
      (typeof metadata?.["name"] === "string" && metadata["name"]) ||
      data.user.email ||
      null;
    const { error } = await supabase.from("call_logs").upsert(
      {
        id: attempt.id,
        phone_number: phone,
        rep_name: repName,
        call_type:
          channel === "whatsapp"
            ? `Call Initiated · WhatsApp · ${attempt.device}`
            : `Call Initiated · ${attempt.device}`,
        duration_seconds: null,
        created_at: new Date(attempt.startedAt).toISOString(),
      },
      // A retry after a lost response must not create another call or overwrite details.
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) throw error;
  }

  return attempt;
}

export function installCallLogging(callbacks: {
  onSaved: (attempt: CallLogAttempt) => void;
  onError: (attempt: CallLogAttempt, error: unknown) => void;
  onReturn?: (attempt: CallLogAttempt, returnedAt: number) => void;
  onChoose?: (choice: CallChoice) => void;
}) {
  let choiceTimer: ReturnType<typeof setTimeout> | undefined;
  const cancelChoice = () => {
    clearTimeout(choiceTimer);
    choiceTimer = undefined;
  };
  let previous: CallLogAttempt | undefined;
  let pending: { attempt: CallLogAttempt; leftApp: boolean } | undefined;
  const markAway = () => {
    // A focus change alone can be the dialler chooser or a browser menu.
    if (pending && document.visibilityState === "hidden") {
      pending.leftApp = true;
      pending.attempt.leftAppAt ??= Date.now();
    }
  };
  const reviewOnReturn = () => {
    if (document.visibilityState === "hidden" || !pending?.leftApp) return;
    const { attempt } = pending;
    pending = undefined;
    callbacks.onReturn?.(attempt, Date.now());
  };
  const visibilityChanged = () => {
    if (document.visibilityState === "hidden") markAway();
    else reviewOnReturn();
  };
  const track = (event: MouseEvent) => {
    if (event.button !== 0) return;
    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    const href = anchor?.getAttribute("href") ?? "";
    const channel =
      anchor?.getAttribute("data-crm-call-channel") === "whatsapp" ? "whatsapp" : "phone";
    if (channel === "phone" && !/^tel:/i.test(href)) return;
    if (channel === "whatsapp" && !/^https:\/\/wa\.me\/[1-9]\d{6,14}$/.test(href)) return;
    let phone: string;
    try {
      phone =
        channel === "whatsapp"
          ? (anchor?.getAttribute("data-crm-call-phone") ?? "").trim()
          : decodeURIComponent(href.slice(4).split("?")[0] ?? "").trim();
    } catch {
      return;
    }
    if (!phone) return;
    const record = anchor?.closest("[data-call-record-id]");
    const relatedId = record?.getAttribute("data-call-record-id");
    const relatedType = record?.getAttribute("data-call-record-type");
    if (
      channel === "phone" &&
      anchor?.getAttribute("data-crm-call-direct") !== "true" &&
      callbacks.onChoose
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      cancelChoice();
      const country = anchor?.closest("[data-call-country]")?.getAttribute("data-call-country");
      const choice: CallChoice = {
        phone,
        ...(relatedId ? { relatedId } : {}),
        ...(relatedType ? { relatedType } : {}),
        ...(country ? { country } : {}),
      };
      // Keep double-click editing: a double click cancels this single-click choice.
      if (event.detail === 0) callbacks.onChoose(choice);
      else
        choiceTimer = setTimeout(() => {
          choiceTimer = undefined;
          callbacks.onChoose?.(choice);
        }, 250);
      return;
    }
    const attempt =
      previous?.phone === phone &&
      previous.channel === channel &&
      Date.now() - previous.startedAt < 2_000
        ? previous
        : createCallLogAttempt(phone, navigator.userAgent, channel);
    attempts.set(event, attempt);
    if (attempt === previous) return;
    previous = attempt;
    if (relatedId && relatedType) {
      attempt.relatedId = relatedId;
      attempt.relatedType = relatedType;
    }
    pending = { attempt, leftApp: false };
    // Keep native tel: navigation synchronous so the mobile dialler can open.
    void attempt.save().then(
      () => callbacks.onSaved(attempt),
      (error: unknown) => callbacks.onError(attempt, error),
    );
  };
  // Capture runs before React buttons/containers stop click propagation.
  document.addEventListener("click", track, true);
  document.addEventListener("dblclick", cancelChoice, true);
  document.addEventListener("visibilitychange", visibilityChanged);
  window.addEventListener("blur", markAway);
  window.addEventListener("focus", reviewOnReturn);
  return () => {
    cancelChoice();
    document.removeEventListener("dblclick", cancelChoice, true);
    document.removeEventListener("click", track, true);
    document.removeEventListener("visibilitychange", visibilityChanged);
    window.removeEventListener("blur", markAway);
    window.removeEventListener("focus", reviewOnReturn);
  };
}

/** Persist elapsed time even when the user closes the call update form. */
export async function saveCallReturn(attempt: CallLogAttempt, returnedAt: number) {
  await attempt.save();
  const { error } = await supabase.rpc("record_crm_call_return", {
    p_call_id: attempt.id,
    p_left_at: new Date(attempt.leftAppAt ?? attempt.startedAt).toISOString(),
    p_returned_at: new Date(returnedAt).toISOString(),
  });
  if (error) throw new Error(error.message);
}
