import { createFileRoute } from "@tanstack/react-router";
import { TeamPerformanceModule } from "@/components/crm/performance-module";
export const Route = createFileRoute("/team-performance")({
  head: () => ({ meta: [{ title: "Team Performance — Zodiac CRM" }] }),
  component: TeamPerformanceModule,
});
