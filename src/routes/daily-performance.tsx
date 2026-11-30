import { createFileRoute } from "@tanstack/react-router";
import { DailyPerformanceModule } from "@/components/crm/performance-module";
export const Route = createFileRoute("/daily-performance")({
  head: () => ({ meta: [{ title: "Daily Performance — Zodiac CRM" }] }),
  component: DailyPerformanceModule,
});
