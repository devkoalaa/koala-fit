"use client";

import { useEffect } from "react";

const EDITABLE = "input, textarea, select, [contenteditable]";

/** Medidas da tela no momento, para entender o bug no aparelho. */
function snapshot(reason: string) {
  const vv = window.visualViewport;
  const nav = document.querySelector("nav")?.getBoundingClientRect();
  return {
    reason,
    at: new Date().toISOString(),
    innerHeight: window.innerHeight,
    outerHeight: window.outerHeight,
    clientHeight: document.documentElement.clientHeight,
    screenHeight: window.screen.height,
    vvHeight: vv ? Math.round(vv.height) : null,
    vvOffsetTop: vv ? Math.round(vv.offsetTop) : null,
    vvPageTop: vv ? Math.round(vv.pageTop) : null,
    vvScale: vv?.scale ?? null,
    scrollY: Math.round(window.scrollY),
    scrollHeight: document.documentElement.scrollHeight,
    navTop: nav ? Math.round(nav.top) : null,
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

/** A <nav> fixa deveria terminar no rodapé da área visível. */
function navMisplaced(): boolean {
  const nav = document.querySelector("nav");
  if (!nav) return false;
  const bottom = nav.getBoundingClientRect().bottom;
  const viewport = window.visualViewport?.height ?? window.innerHeight;
  return Math.abs(bottom - viewport) > 4;
}

/**
 * iOS standalone (WebKit): ao voltar do segundo plano (às vezes com o teclado
 * aberto antes), os elementos fixed (menu de baixo, timer de descanso) ficam
 * presos no meio da tela. Defesas, da mais leve à mais forte:
 * - ao esconder o app, tira o foco do campo para o teclado fechar antes;
 * - ao voltar, ou quando a viewport visível cresce, um scroll de 1px;
 * - se o menu ainda estiver fora do rodapé, força o recálculo dos fixed
 *   (tira e devolve o position) e registra as medidas para diagnóstico.
 */
export function ViewportRecovery() {
  useEffect(() => {
    const nudge = () => {
      const { scrollX, scrollY } = window;
      window.scrollTo(scrollX, scrollY + 1);
      window.scrollTo(scrollX, scrollY);
    };

    const forceFixedRelayout = () => {
      const fixed = [...document.querySelectorAll<HTMLElement>("body *")].filter(
        (el) => getComputedStyle(el).position === "fixed",
      );
      for (const el of fixed) el.style.position = "static";
      void document.body.offsetHeight;
      for (const el of fixed) el.style.position = "";
    };

    const check = (reason: string) => {
      requestAnimationFrame(() => {
        nudge();
        setTimeout(() => {
          if (!navMisplaced()) {
            if (reason === "visible") report(snapshot(`${reason}:ok`));
            return;
          }
          const before = snapshot(`${reason}:misplaced`);
          forceFixedRelayout();
          setTimeout(() => report({ ...before, healed: !navMisplaced(), after: snapshot("after-heal") }), 150);
        }, 250);
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        const el = document.activeElement;
        if (el instanceof HTMLElement && el.matches(EDITABLE)) el.blur();
      } else {
        check("visible");
      }
    };

    const viewport = window.visualViewport;
    let lastHeight = viewport?.height ?? 0;
    const onViewportResize = () => {
      if (!viewport) return;
      // Só quando cresce de forma significativa: é o teclado fechando.
      if (viewport.height > lastHeight + 100) check("keyboard-closed");
      lastHeight = viewport.height;
    };
    const onPageShow = () => check("pageshow");
    const onFocus = () => check("focus");

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);
    viewport?.addEventListener("resize", onViewportResize);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
      viewport?.removeEventListener("resize", onViewportResize);
    };
  }, []);

  return null;
}
