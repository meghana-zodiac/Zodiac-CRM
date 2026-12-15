import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ upsert: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ upsert: db.upsert }) },
}));
import { confirmCrmEmailSent, emailRecipient } from "./crm-email-confirmation";
beforeEach(() => {
  vi.clearAllMocks();
  db.upsert.mockResolvedValue({ error: null });
});
describe("CRM email confirmation", () => {
  it("recognises Gmail and email links without capturing unrelated URLs", () => {
    expect(emailRecipient("https://mail.google.com/mail/?view=cm&to=hr%40example.com")).toBe(
      "hr@example.com",
    );
    expect(emailRecipient("mailto:hr@example.com?subject=Proposal")).toBe("hr@example.com");
    expect(emailRecipient("https://other.example/?to=hr@example.com")).toBeNull();
  });
  it("requires explicit sent confirmation before a write", async () => {
    await expect(
      confirmCrmEmailSent({ id: "one", recipient: "hr@example.com" }, "Nuzhat K"),
    ).rejects.toThrow("incomplete");
    expect(db.upsert).not.toHaveBeenCalled();
  });
  it("preserves the CRM record link and uses one stable ID for retries", async () => {
    const email = {
      id: "one",
      recipient: "hr@example.com",
      relatedId: "lead-one",
      relatedType: "Lead",
      confirmedAt: "2026-12-15T08:00:00Z",
    };
    await confirmCrmEmailSent(email, "Nuzhat K");
    await confirmCrmEmailSent(email, "Nuzhat K");
    for (const [row, options] of db.upsert.mock.calls) {
      expect(row).toMatchObject({
        id: "one",
        related_to_id: "lead-one",
        owner_name: "Nuzhat K",
        due_date: email.confirmedAt,
        service_details: { source: "CRM email confirmed", confirmation: "user_confirmed_sent" },
      });
      expect(options).toEqual({ onConflict: "id", ignoreDuplicates: true });
    }
  });
  it("keeps errors visible so the confirmation can be retried", async () => {
    db.upsert.mockResolvedValue({ error: { message: "Offline" } });
    await expect(
      confirmCrmEmailSent(
        { id: "one", recipient: "hr@example.com", confirmedAt: "2026-12-15T08:00:00Z" },
        "Nuzhat K",
      ),
    ).rejects.toThrow("Offline");
  });
});
