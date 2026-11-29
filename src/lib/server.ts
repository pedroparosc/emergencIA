/**
 * Utilitários compartilhados pelas rotas de API (somente servidor).
 */
import { timingSafeEqual } from "node:crypto";
import { createDeciderInterpreter } from "@/lib/ai/decider";
import { DefaultNotifier } from "@/lib/alerts/notifier";
import { aiConfig, dashboardToken, failClosed } from "@/lib/config";
import type { OrchestratorDeps } from "@/lib/conversation/orchestrator";
import { geocodeAddress } from "@/lib/geo/geocode";
import { getStore } from "@/lib/store";

/**
 * Dependências reais: Store configurado, notificador padrão, geocodificador, relógio do sistema
 * e, se OPENROUTER_API_KEY estiver definida, a IA da triagem.
 */
export function defaultDeps(): OrchestratorDeps {
  const store = getStore();
  const ai = aiConfig();
  return {
    store,
    notifier: new DefaultNotifier(store),
    now: () => Date.now(),
    geocode: (address) => geocodeAddress(address),
    interpret: ai ? createDeciderInterpreter(ai) : undefined,
  };
}

/**
 * Verifica o token do painel do hospital. Aceita `Authorization: Bearer <token>` ou o
 * cabeçalho `x-dashboard-token`. Sem DASHBOARD_TOKEN configurado, o acesso só é liberado FORA
 * de produção; em produção o painel fica bloqueado (ver `failClosed` em config.ts).
 */
export function isDashboardAuthorized(request: Request): boolean {
  const expected = dashboardToken();
  if (!expected) return !failClosed();
  const header = request.headers.get("authorization");
  const received = header?.startsWith("Bearer ") ? header.slice(7) : request.headers.get("x-dashboard-token");
  if (!received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Guarda das rotas do painel: devolve a resposta de erro, ou `null` se a requisição pode seguir.
 * - 503 quando o painel está bloqueado por falta de DASHBOARD_TOKEN em produção;
 * - 401 quando o token não foi enviado ou está errado.
 */
export function dashboardGuard(request: Request): Response | null {
  if (!dashboardToken() && failClosed()) {
    console.error("[painel] DASHBOARD_TOKEN não configurado em produção: painel bloqueado.");
    return Response.json(
      { error: "Painel bloqueado: configure DASHBOARD_TOKEN no servidor.", code: "DASHBOARD_NOT_CONFIGURED" },
      { status: 503 },
    );
  }
  if (!isDashboardAuthorized(request)) {
    return Response.json({ error: "Não autorizado. Informe o token do painel." }, { status: 401 });
  }
  return null;
}

/**
 * IP de quem fez a requisição (para limitar o simulador). Na Vercel, o primeiro item de
 * `x-forwarded-for` é o IP real do cliente.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "desconhecido";
}

/** Resposta 429 padrão com o cabeçalho Retry-After. */
export const tooManyRequests = (retryAfterSeconds: number, error = "Muitas requisições. Tente de novo em instantes."): Response =>
  Response.json({ error }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
