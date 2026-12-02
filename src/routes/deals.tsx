import { createFileRoute, redirect } from "@tanstack/react-router";

// Keep saved links usable after retiring the standalone proposal/SLA module.
export const Route = createFileRoute("/deals")({
  beforeLoad: () => {
    throw redirect({ to: "/leads", replace: true });
  },
});
