import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { SESSION_COOKIE } from "./constants";

export { SESSION_COOKIE };
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type SessionUser = typeof users.$inferSelect;

export async function createSession(userId: string): Promise<void> {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await db.insert(sessions).values({ userId, tokenHash, expiresAt });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

// SSO (Authelia na frente, pelo Caddy): quem passou por lá chega com
// Remote-User e Remote-Email. Só valem junto com a chave interna X-Koala-SSO
// (SSO_CHAVE), que o Caddy acrescenta depois do Authelia e apaga quando vem do
// cliente: a porta escuta só em 127.0.0.1, mas outros containers da rede db
// alcançam o app direto. Sem SSO_CHAVE, o SSO não vale. O usuário do Fit é o
// que tem o mesmo e-mail.
const SSO_USERS = (process.env.SSO_USUARIOS ?? "herbert")
  .split(",")
  .map((u) => u.trim())
  .filter(Boolean);
const SSO_KEY = Buffer.from(process.env.SSO_CHAVE ?? "");

function ssoKeyValid(h: Headers): boolean {
  const received = Buffer.from(h.get("x-koala-sso") ?? "");
  return SSO_KEY.length >= 32 && received.length === SSO_KEY.length && timingSafeEqual(received, SSO_KEY);
}

export async function isSsoRequest(): Promise<boolean> {
  const h = await headers();
  return ssoKeyValid(h) && SSO_USERS.includes(h.get("remote-user") ?? "");
}

async function ssoUser(): Promise<SessionUser | null> {
  const h = await headers();
  const email = h.get("remote-email");
  if (!email || !ssoKeyValid(h) || !SSO_USERS.includes(h.get("remote-user") ?? "")) return null;
  const rows = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return rows[0] ?? null;
}

// cache() dedupes this within a single request's render tree (layout + page
// both call it without triggering two DB round trips).
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return ssoUser();

  const tokenHash = hashToken(token);
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1);

  return rows[0]?.user ?? (await ssoUser());
});

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (token) {
    const tokenHash = hashToken(token);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }

  cookieStore.delete(SESSION_COOKIE);
}
