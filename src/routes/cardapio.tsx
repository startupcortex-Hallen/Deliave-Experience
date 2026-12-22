import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/cardapio")({
  beforeLoad: () => {
    throw redirect({ to: "/", hash: "cardapio", replace: true });
  },
});
