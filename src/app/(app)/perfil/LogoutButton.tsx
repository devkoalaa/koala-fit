"use client";

import { useTransition } from "react";
import { Button } from "@/design-system/components/Button";
import { logoutAction } from "@/app/login/actions";

export function LogoutButton() {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="danger"
      fullWidth
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await logoutAction();
          if (result?.sso) {
            // O Caddy repassa ao Authelia, que apaga a sessão e o cookie do SSO.
            await fetch("/_sso/sair", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => {});
            window.location.replace("/");
          }
        })
      }
    >
      Sair
    </Button>
  );
}
