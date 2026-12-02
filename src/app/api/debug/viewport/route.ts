import { getCurrentUser } from "@/lib/auth/session";

// Caixa-preta do bug do iPhone (menu e timer presos no meio da tela ao voltar
// ao app): o ViewportRecovery manda as medidas da tela e elas vão para o log do
// container (docker logs koala-fit | grep viewport). Temporário: remover junto
// com o envio quando o bug estiver resolvido.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });

  const body = await request.text();
  if (body.length <= 4_000) console.log(`[viewport] ${body}`);
  return new Response(null, { status: 204 });
}
