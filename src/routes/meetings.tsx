import { createFileRoute } from "@tanstack/react-router";
import { MeetingsModule } from "@/components/crm/meetings-module";

export const Route = createFileRoute("/meetings")({
  head: () => ({
    meta: [
      { title: "Client Meetings — Zodiac HR Consultants" },
      {
        name: "description",
        content: "Schedule client meetings, record outcomes and set follow-ups.",
      },
      { property: "og:title", content: "Client Meetings — Zodiac HR Consultants" },
      {
        property: "og:description",
        content: "Schedule client meetings, record outcomes and set follow-ups.",
      },
    ],
  }),
  component: MeetingsModule,
});
