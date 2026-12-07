import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "@/lib/auth/session";

// Foto de perfil (a mesma do Koala Bank). Fica fora de public/ para só ser
// entregue a quem está logado; o next.config inclui private/ no standalone.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 404 });

  const foto = await readFile(path.join(process.cwd(), "private", "avatar.webp"));
  return new Response(new Uint8Array(foto), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=86400" },
  });
}
