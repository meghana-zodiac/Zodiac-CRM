import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/eod")({
  beforeLoad: () => {
    throw redirect({ to: "/daily-performance", replace: true });
  },
});
