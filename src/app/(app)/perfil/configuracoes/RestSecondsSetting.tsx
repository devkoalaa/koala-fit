"use client";

import { useState, useTransition } from "react";
import { Card } from "@/design-system/components/Card";
import { NumberStepper } from "@/design-system/components/NumberStepper";
import { Button } from "@/design-system/components/Button";
import { useToast } from "@/design-system/components/Toast";
import {
  REST_SECONDS_DEFAULT,
  REST_SECONDS_MAX,
  REST_SECONDS_MIN,
  REST_SECONDS_OFF,
  REST_SECONDS_STEP,
  formatRest,
} from "@/lib/rest";
import { cn } from "@/lib/cn";
import { updateRestSeconds } from "./actions";

export function RestSecondsSetting({ initialRestSeconds }: { initialRestSeconds: number }) {
  const [enabled, setEnabled] = useState(initialRestSeconds !== REST_SECONDS_OFF);
  const [restSeconds, setRestSeconds] = useState(
    initialRestSeconds === REST_SECONDS_OFF ? REST_SECONDS_DEFAULT : initialRestSeconds,
  );
  const [pending, startTransition] = useTransition();
  const { show } = useToast();

  function save() {
    startTransition(async () => {
      await updateRestSeconds(enabled ? restSeconds : REST_SECONDS_OFF);
      show(enabled ? "Tempo de descanso atualizado." : "Timer de descanso desligado.", "success");
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="font-semibold text-text">Tempo de descanso</p>
        <p className="text-sm text-text-secondary">
          Quanto tempo o timer conta depois de cada série concluída no treino.
        </p>
      </div>
      <div className="flex gap-1 rounded-md bg-surface p-1">
        {[
          { value: true, label: "Ligado" },
          { value: false, label: "Desligado" },
        ].map((opt) => (
          <button
            key={opt.label}
            type="button"
            onClick={() => setEnabled(opt.value)}
            className={cn(
              "min-h-9 flex-1 rounded-md px-2 text-sm font-medium transition-colors",
              enabled === opt.value ? "bg-bg-elevated text-text shadow-sm" : "text-text-secondary",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {enabled ? (
        <>
          <NumberStepper
            value={restSeconds}
            min={REST_SECONDS_MIN}
            max={REST_SECONDS_MAX}
            step={REST_SECONDS_STEP}
            suffix="s"
            onChange={setRestSeconds}
          />
          <p className="text-sm text-text-tertiary">{formatRest(restSeconds)} de descanso.</p>
        </>
      ) : (
        <p className="text-sm text-text-tertiary">O timer não aparece depois das séries.</p>
      )}
      <Button fullWidth loading={pending} onClick={save}>
        Salvar
      </Button>
    </Card>
  );
}
