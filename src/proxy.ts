import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/constants";

// Optimistic gate: redirects to /login when there's no session cookie at all.
// This is a fast, DB-free check — the real session (cookie signature/expiry
// against the `sessions` table) is validated in the (app) route group layout.
export function proxy(request: NextRequest) {
  // Escrita só vinda da própria página: o cookie do SSO vale para todo
  // *.devkoala.com e o navegador o manda mesmo quando o pedido parte de outro
  // site do domínio. (As Server Actions já conferem a Origin; isto cobre /api.)
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const site = request.headers.get("sec-fetch-site");
    const origin = request.headers.get("origin");
    let crossOrigin = Boolean(site && site !== "same-origin" && site !== "none");
    if (!crossOrigin && origin) {
      try {
        crossOrigin = new URL(origin).host !== request.headers.get("host");
      } catch {
        crossOrigin = true;
      }
    }
    if (crossOrigin) return new NextResponse("Origem não permitida", { status: 403 });
  }

  // Remote-User: entrou pelo SSO (Authelia); quem confere de verdade é o layout.
  const hasSession = request.cookies.has(SESSION_COOKIE) || request.headers.has("remote-user");

  if (!hasSession) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Every route except:
     * - /login
     * - Next internals (_next/static, _next/image)
     * - PWA/static files (manifest, icons, favicon, apple touch icon, service worker)
     */
    "/((?!login|_next/static|_next/image|manifest\\.webmanifest|sw\\.js|icons|icon|apple-icon|apple-touch-icon|favicon\\.ico).*)",
  ],
};
