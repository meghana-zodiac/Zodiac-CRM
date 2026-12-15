import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ writes: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: async () => ({
        data: { user: { id: "nuzhat", email: "nuzhat@example.com" } },
        error: null,
      }),
    },
    from: (table: string) =>
      table === "bd_team_members"
        ? {
            select: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: { display_name: "Nuzhat K" } }) }),
            }),
          }
        : {
            upsert: async (...args: unknown[]) => {
              db.writes(...args);
              return { error: null };
            },
          },
  },
}));
import { callLogForEvent, installCallLogging } from "./call-logging";
class FakeElement {
  constructor(public attributes: Record<string, string>) {}
  getAttribute(name: string) {
    return this.attributes[name] ?? null;
  }
  closest(selector: string) {
    return selector === "a[href]" || this.attributes["data-call-record-id"] ? this : null;
  }
}
class FakeDocument extends EventTarget {
  visibilityState = "visible";
}
let doc: FakeDocument;
let win: EventTarget;
let stop: (() => void) | undefined;
const click = (attrs: Record<string, string>) => {
  const event = new Event("click");
  Object.defineProperties(event, {
    target: { value: new FakeElement(attrs) },
    button: { value: 0 },
  });
  doc.dispatchEvent(event);
  return event;
};
beforeEach(() => {
  vi.clearAllMocks();
  doc = new FakeDocument();
  win = new EventTarget();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", { userAgent: "Android Mobile" });
  vi.stubGlobal("Element", FakeElement);
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe("call channel event logging", () => {
  it("ignores a normal WhatsApp chat link", async () => {
    stop = installCallLogging({ onSaved: vi.fn(), onError: vi.fn() });
    const event = click({ href: "https://wa.me/442079460123" });
    expect(callLogForEvent(event)).toBeUndefined();
    expect(db.writes).not.toHaveBeenCalled();
  });
  it("records the explicit WhatsApp call, deduplicates a double tap, and reviews it on return", async () => {
    const saved = vi.fn(),
      returned = vi.fn();
    stop = installCallLogging({ onSaved: saved, onError: vi.fn(), onReturn: returned });
    const attrs = {
      href: "https://wa.me/442079460123",
      "data-crm-call-channel": "whatsapp",
      "data-crm-call-phone": "+442079460123",
      "data-call-record-id": "lead-one",
      "data-call-record-type": "Lead",
    };
    const event = click(attrs);
    click(attrs);
    await vi.waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(db.writes).toHaveBeenCalledTimes(1);
    expect(callLogForEvent(event)).toMatchObject({
      channel: "whatsapp",
      relatedId: "lead-one",
      relatedType: "Lead",
      phone: "+442079460123",
    });
    win.dispatchEvent(new Event("blur"));
    win.dispatchEvent(new Event("focus"));
    expect(returned).not.toHaveBeenCalled();
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(returned).toHaveBeenCalledTimes(1);
  });
  it("keeps normal calls separate from WhatsApp calls to the same number", async () => {
    stop = installCallLogging({ onSaved: vi.fn(), onError: vi.fn() });
    const phone = click({ href: "tel:+442079460123" });
    const wa = click({
      href: "https://wa.me/442079460123",
      "data-crm-call-channel": "whatsapp",
      "data-crm-call-phone": "+442079460123",
    });
    expect(callLogForEvent(phone)?.id).not.toBe(callLogForEvent(wa)?.id);
    await vi.waitFor(() => expect(db.writes).toHaveBeenCalledTimes(2));
  });
});
