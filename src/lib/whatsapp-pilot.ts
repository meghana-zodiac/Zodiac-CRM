import { sameCrmOwner } from "./crm-owner";

type PilotLead = {
  contact_name: string | null;
  owner_name: string | null;
};

type PilotMember = {
  display_name: string;
  access_role: string;
  access_status: string;
  active: boolean;
};

const PILOT_BD_NAMES = new Set(["edward", "debarati", "nuzhat"]);

function nameParts(value: string | null) {
  return (value ?? "").trim().split(/\s+/).filter(Boolean);
}

function matchesAssignedOwner(owner: string, member: string) {
  if (sameCrmOwner(owner, member)) return true;

  const ownerParts = nameParts(owner.toLowerCase().replace(/\.$/, ""));
  const memberParts = nameParts(member.toLowerCase().replace(/\.$/, ""));
  if (ownerParts[0] !== memberParts[0]) return false;
  if (ownerParts.length === 1 || memberParts.length === 1) return true;

  const ownerLast = ownerParts.at(-1)!;
  const memberLast = memberParts.at(-1)!;
  if (ownerParts.length !== 2 || memberParts.length !== 2) return false;
  return ownerLast[0] === memberLast[0] && (ownerLast.length === 1 || memberLast.length === 1);
}

export function previewWhatsAppPilot(lead: PilotLead, members: readonly PilotMember[]) {
  const contactName = lead.contact_name?.trim().replace(/^(?:mr|mrs|ms|miss|dr)\.?\s+/i, "");
  const [hrFirstName] = nameParts(contactName ?? null);
  if (!hrFirstName || !/^\p{L}[\p{L}\p{M}'’.-]*$/u.test(hrFirstName)) {
    return { error: "Add the HR contact’s name to preview the message." } as const;
  }

  const owner = lead.owner_name?.trim();
  if (!owner) return { error: "Assign a BD owner to preview the message." } as const;

  const matchingMembers = members.filter(
    (member) =>
      member.active &&
      member.access_status === "approved" &&
      member.access_role === "bd_member" &&
      matchesAssignedOwner(owner, member.display_name),
  );
  const [assignedMember] = matchingMembers;
  const [bdFirstName] = nameParts(assignedMember?.display_name ?? null);
  if (matchingMembers.length !== 1 || !bdFirstName || !PILOT_BD_NAMES.has(bdFirstName.toLowerCase())) {
    return { error: "Check that the lead has one assigned pilot BD owner." } as const;
  }

  const templateParams: [string, string] = [hrFirstName, bdFirstName];
  const message = `Hello ${hrFirstName},

I hope you’re doing well. This is ${bdFirstName} from Zodiac HR Consultants. I wanted to check in and see if your team has any current or upcoming hiring requirements where we could offer support.

If there’s a role you’re looking to fill, please feel free to share the job title and location here. I’d be happy to learn more about what you’re looking for and discuss how we can help.`;

  return { templateParams, message } as const;
}
