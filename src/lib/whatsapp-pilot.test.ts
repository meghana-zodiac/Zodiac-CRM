import { describe, expect, it } from "vitest";
import { previewWhatsAppPilot } from "./whatsapp-pilot";

const members = ["Edward DS", "Debarati Das", "Nuzhat Khan"].map((display_name) => ({
  display_name,
  access_role: "bd_member",
  access_status: "approved",
  active: true,
}));

describe("WhatsApp pilot preview", () => {
  it.each([
    ["Ms. Maya Shah", "Edward DS", "Maya", "Edward"],
    ["Aditi Rao", "Debarati Das", "Aditi", "Debarati"],
    [" Dr. Sana Mehta ", "Nuzhat K", "Sana", "Nuzhat"],
  ])("uses the HR first name and assigned BD for %s", (contact_name, owner_name, hr, bd) => {
    const preview = previewWhatsAppPilot({ contact_name, owner_name }, members);
    expect(preview).toMatchObject({ templateParams: [hr, bd] });
    expect(preview.message).toContain(`Hello ${hr},\n\n`);
    expect(preview.message).toContain(`This is ${bd} from Zodiac HR Consultants.`);
  });

  it("requires a real owner match and a named contact", () => {
    expect(
      previewWhatsAppPilot({ contact_name: null, owner_name: "Edward DS" }, members),
    ).toHaveProperty("error");
    expect(
      previewWhatsAppPilot({ contact_name: "Maya Shah", owner_name: null }, members),
    ).toHaveProperty("error");
    expect(
      previewWhatsAppPilot({ contact_name: "Maya Shah", owner_name: "Edward Jones" }, members),
    ).toHaveProperty("error");
  });

  it("flags ambiguous and inactive assignments", () => {
    const lead = { contact_name: "Sana Mehta", owner_name: "Nuzhat K" };
    expect(
      previewWhatsAppPilot(lead, [...members, { ...members[2], display_name: "Nuzhat Kapoor" }]),
    ).toHaveProperty("error");
    expect(
      previewWhatsAppPilot(lead, members.map((member) => ({ ...member, active: false }))),
    ).toHaveProperty("error");
  });
});
