/**
 * API do simulador web — mesmo motor de conversa do WhatsApp, sem precisar da Meta.
 *
 * POST { sessionId, input }  → { messages }  processa uma mensagem do usuário
 * GET  ?sessionId=...        → { messages }  mensagens assíncronas pendentes (ex.: status do chamado)
 *
 * Proteções (o simulador é público):
 *   - desligado por padrão em produção (ENABLE_SIMULATOR=true para ligar);
 *   - limite de mensagens e de polling por IP (429 + Retry-After);
 *   - limite de CHAMADOS por IP por hora: acima dele a conversa segue, mas nenhum chamado é aberto;
 *   - chamados ficam marcados como "simulator" e aparecem separados no painel.
 */
import { z } from "zod";
import { simulatorEnabled, simulatorLimits } from "@/lib/config";
import { handleIncoming } from "@/lib/conversation/orchestrator";
import { clientIp, defaultDeps, tooManyRequests } from "@/lib/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Id anônimo gerado no navegador (sem dados pessoais). */
const SessionId = z.string().regex(/^[a-zA-Z0-9-]{8,64}$/);

const Input = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string().min(1).max(1000) }),
  z.object({ kind: z.literal("choice"), id: z.string().min(1).max(256), title: z.string().max(100).optional() }),
  z.object({
    kind: z.literal("location"),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    name: z.string().max(200).optional(),
    address: z.string().max(300).optional(),
  }),
]);

const Body = z.object({ sessionId: SessionId, input: Input });

const MINUTE = 60;
const HOUR = 60 * 60;

const disabled = () => Response.json({ error: "Simulador desativado" }, { status: 404 });

export async function POST(request: Request): Promise<Response> {
  if (!simulatorEnabled()) return disabled();
  const deps = defaultDeps();
  const ip = clientIp(request);
  const limits = simulatorLimits();

  if ((await deps.store.incrementCounter(`sim:msg:${ip}`, MINUTE)) > limits.messagesPerMinute) {
    return tooManyRequests(MINUTE, "Muitas mensagens em pouco tempo. Aguarde um minuto.");
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Requisição inválida", issues: parsed.error.issues }, { status: 400 });
  }
  const { sessionId, input } = parsed.data;
  const { messages, session } = await handleIncoming(
    { channel: "simulator", userId: sessionId, input },
    {
      ...deps,
      allowDispatch: async () => (await deps.store.incrementCounter(`sim:alert:${ip}`, HOUR)) <= limits.alertsPerHour,
    },
  );
  return Response.json({ messages, step: session.step, severity: session.severity ?? null, alertId: session.alertId ?? null });
}

export async function GET(request: Request): Promise<Response> {
  if (!simulatorEnabled()) return disabled();
  const parsed = SessionId.safeParse(new URL(request.url).searchParams.get("sessionId"));
  if (!parsed.success) return Response.json({ error: "sessionId inválido" }, { status: 400 });
  const deps = defaultDeps();
  if ((await deps.store.incrementCounter(`sim:poll:${clientIp(request)}`, MINUTE)) > simulatorLimits().pollsPerMinute) {
    return tooManyRequests(MINUTE);
  }
  const messages = await deps.store.drainOutbox(`simulator:${parsed.data}`);
  return Response.json({ messages });
}
