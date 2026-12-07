"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

/** Foto de perfil em círculo; sem ela (ou se falhar), a inicial do nome. */
export function Avatar({ name, size = 48, className }: { name: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const initial = (name?.trim()[0] ?? "?").toUpperCase();

  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft font-bold text-primary",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden="true"
    >
      {initial}
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element -- rota privada, sem otimização de imagem
        <img
          src="/api/avatar"
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
