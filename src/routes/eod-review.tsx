import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/eod-review")({
  beforeLoad: () => {
    throw redirect({ to: "/team-performance", replace: true });
  },
});
