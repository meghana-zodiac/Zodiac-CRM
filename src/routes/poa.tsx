import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/poa")({
  beforeLoad: () => {
    throw redirect({ to: "/daily-performance", replace: true });
  },
});
