"use client";

import { useEffect } from "react";

const EDITABLE = "input, textarea, select, [contenteditable]";
// Diferença entre a altura da página e a da área visível que só o teclado explica.
const KEYBOARD_GAP = 120;
// Depois de voltar ao app, quanto tempo seguir tentando (e de quanto em quanto).
const RETRY_MS = 1_000;
const RETRY_FOR_MS = 15_000;

/** Medidas da tela no momento, para entender o bug no aparelho. */
function snapshot(reason: string) {
  const vv = window.visualViewport;
  const nav = document.querySelector("nav")?.getBoundingClientRect();
  return {
    reason,
    at: new Date().toISOString(),
    innerHeight: window.innerHeight,
    vvHeight: vv ? Math.round(vv.height) : null,
    vvOffsetTop: vv ? Math.round(vv.offsetTop) : null,
    scrollY: Math.round(window.scrollY),
    navBottom: nav ? Math.round(nav.bottom) : null,
    active: document.activeElement?.tagName ?? null,
    path: location.pathname,
  };
}

function report(data: object) {
  try {
    navigator.sendBeacon("/api/debug/viewport", new Blob([JSON.stringify(data)], { type: "application/json" }));
  } catch {
    // Diagnóstico: falhar em silêncio.
  }
}

/**
 * "Teclado fantasma": a área visível encolhe como se o teclado estivesse aberto,
 * mas nenhum campo tem foco. É o que deixa o menu e o timer no meio da tela.
 */
function phantomKeyboard(): boolean {
  const vv = window.visualViewport;
  if (!vv) return false;
  const editing = document.activeElement instanceof HTMLElement && document.activeElement.matches(EDITABLE);
  return !editing && vv.height < window.innerHeight - KEYBOARD_GAP;
}

/**
 * Faz o WebKit reler a configuração de tela: troca o conteúdo da meta viewport
 * por um equivalente e devolve no quadro seguinte. Isso obriga o recálculo da
 * área visível, que é o que fica preso.
 */
function reapplyViewportMeta() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  const original = meta.content;
  meta.content = `${original}, shrink-to-fit=no`;
  requestAnimationFrame(() => {
    meta.content = original;
    const { scrollX, scrollY } = window;
    window.scrollTo(scrollX, scrollY + 1);
    window.scrollTo(scrollX, scrollY);
  });
}

/**
 * iOS standalone (WebKit): ao voltar do segundo plano, às vezes a área visível
 * (visualViewport) fica do tamanho de quando o teclado está aberto, sem teclado
 * nenhum, e o menu de baixo e o timer aparecem no meio da tela até o sistema
 * recalcular sozinho (segundos depois). Ao voltar ao app, ou quando a área
 * visível encolhe sem campo em foco, reaplica a meta viewport a cada segundo
 * até normalizar, e manda as medidas para o log (temporário).
 */
export function ViewportRecovery() {
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    const heal = (reason: string) => {
      if (timer || !phantomKeyboard()) return;
      const started = Date.now();
      const before = snapshot(`${reason}:phantom`);
      let attempts = 0;
      reapplyViewportMeta();
      timer = setInterval(() => {
        attempts++;
        if (!phantomKeyboard()) {
          stop();
          report({ ...before, healed: true, attempts, ms: Date.now() - started, after: snapshot("after") });
        } else if (Date.now() - started > RETRY_FOR_MS) {
          stop();
          report({ ...before, healed: false, attempts, ms: Date.now() - started, after: snapshot("after") });
        } else {
          reapplyViewportMeta();
        }
      }, RETRY_MS);
    };

    // Ao voltar, o fantasma às vezes só aparece depois de alguns quadros.
    const checkSoon = (reason: string) => {
      for (const delay of [100, 500, 1_500]) setTimeout(() => heal(reason), delay);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stop();
        const el = document.activeElement;
        if (el instanceof HTMLElement && el.matches(EDITABLE)) el.blur();
      } else {
        checkSoon("visible");
      }
    };
    const onPageShow = () => checkSoon("pageshow");
    const onFocus = () => checkSoon("focus");
    const onViewportResize = () => heal("resize");
    const onScroll = () => heal("scroll");

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.visualViewport?.addEventListener("resize", onViewportResize);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("scroll", onScroll);
      window.visualViewport?.removeEventListener("resize", onViewportResize);
    };
  }, []);

  return null;
}
