/**
 * Travas de segurança: bloqueio por padrão em produção, simulador e geocodificação.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { failClosed, geocodingConfig, simulatorEnabled } from "@/lib/config";
import { buildQuery, geocodeAddress } from "@/lib/geo/geocode";
import { clientIp, dashboardGuard } from "@/lib/server";
import { MemoryStore } from "@/lib/store";

const SECRETS = ["DASHBOARD_TOKEN", "WHATSAPP_APP_SECRET", "ENABLE_SIMULATOR", "ALLOW_INSECURE_DEFAULTS", "SIMULATOR_MAX_ALERTS_PER_HOUR", "SIMULATOR_MAX_MESSAGES_PER_MINUTE"];

beforeEach(() => {
  for (const name of SECRETS) vi.stubEnv(name, "");
  // As rotas usam o geocodificador real: desliga para os testes não acessarem a rede.
  vi.stubEnv("GEOCODING", "off");
  // Isola o Store global usado pelas rotas.
  (globalThis as { __emergenciaStore?: unknown }).__emergenciaStore = new MemoryStore();
});
afterEach(() => vi.unstubAllEnvs());

const req = (headers: Record<string, string> = {}) => new Request("https://x.test/api/alerts", { headers });

describe("modo seguro (fail-closed)", () => {
  it("fora de produção, sem segredos, o painel fica aberto", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(failClosed()).toBe(false);
    expect(dashboardGuard(req())).toBeNull();
  });

  it("em produção, sem DASHBOARD_TOKEN, o painel responde 503", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = dashboardGuard(req());
    expect(res?.status).toBe(503);
    expect(((await res!.json()) as { code: string }).code).toBe("DASHBOARD_NOT_CONFIGURED");
  });

  it("ALLOW_INSECURE_DEFAULTS=true desliga a trava (uso local)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_INSECURE_DEFAULTS", "true");
    expect(dashboardGuard(req())).toBeNull();
  });

  it("com DASHBOARD_TOKEN, exige o token certo", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_TOKEN", "segredo-123");
    expect(dashboardGuard(req())?.status).toBe(401);
    expect(dashboardGuard(req({ authorization: "Bearer errado" }))?.status).toBe(401);
    expect(dashboardGuard(req({ authorization: "Bearer segredo-123" }))).toBeNull();
    expect(dashboardGuard(req({ "x-dashboard-token": "segredo-123" }))).toBeNull();
  });

  it("em produção, o webhook sem WHATSAPP_APP_SECRET recusa mensagens", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { POST } = await import("@/app/api/whatsapp/webhook/route");
    const res = await POST(new Request("https://x.test/api/whatsapp/webhook", { method: "POST", body: "{}" }));
    expect(res.status).toBe(503);
  });
});

describe("simulador", () => {
  it("desligado por padrão em produção, ligado em desenvolvimento", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(simulatorEnabled()).toBe(false);
    vi.stubEnv("ENABLE_SIMULATOR", "true");
    expect(simulatorEnabled()).toBe(true);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_SIMULATOR", "");
    expect(simulatorEnabled()).toBe(true);
    vi.stubEnv("ENABLE_SIMULATOR", "false");
    expect(simulatorEnabled()).toBe(false);
  });

  const post = (POST: (r: Request) => Promise<Response>, ip: string, sessionId: string, text: string) =>
    POST(
      new Request("https://x.test/api/simulator", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1` },
        body: JSON.stringify({ sessionId, input: { kind: "text", text } }),
      }),
    );

  it("limita mensagens por IP com 429", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SIMULATOR_MAX_MESSAGES_PER_MINUTE", "3");
    const { POST } = await import("@/app/api/simulator/route");
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await post(POST, "203.0.113.7", "sessao-teste-1", "oi")).status);
    expect(statuses).toEqual([200, 200, 200, 429]);
    // Outro IP não é afetado.
    expect((await post(POST, "198.51.100.2", "sessao-teste-2", "oi")).status).toBe(200);
  });

  it("limita chamados por IP: acima do limite a conversa segue sem abrir chamado", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SIMULATOR_MAX_ALERTS_PER_HOUR", "1");
    const { POST } = await import("@/app/api/simulator/route");
    const ip = "203.0.113.50";
    const first = (await (await post(POST, ip, "sessao-alerta-1", "ela não respira")).json()) as { alertId: string | null };
    await post(POST, ip, "sessao-alerta-1", "Rua Vergueiro, 1000");
    const second = await post(POST, ip, "sessao-alerta-2", "ela não respira");
    const final = (await (await post(POST, ip, "sessao-alerta-2", "Rua Vergueiro, 1000")).json()) as {
      alertId: string | null;
      messages: Array<{ text: string }>;
    };
    expect(first).toBeDefined();
    expect(second.status).toBe(200);
    expect(final.alertId).toBeNull();
    expect(final.messages[0]?.text).toContain("Limite de chamados de simulação");
    const store = (globalThis as unknown as { __emergenciaStore: MemoryStore }).__emergenciaStore;
    expect(await store.listAlerts()).toHaveLength(1);
  });

  it("clientIp usa o primeiro IP de x-forwarded-for", () => {
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(req({ "x-real-ip": "198.51.100.1" }))).toBe("198.51.100.1");
    expect(clientIp(req())).toBe("desconhecido");
  });
});

describe("geocodificação", () => {
  const config = {
    url: "https://geo.test/search",
    userAgent: "teste",
    region: "São Paulo, SP, Brasil",
    countryCode: "br",
    timeoutMs: 1000,
  };

  it("acrescenta a região só quando o endereço não cita a cidade", () => {
    expect(buildQuery("Rua Vergueiro, 1000", config.region)).toBe("Rua Vergueiro, 1000, São Paulo, SP, Brasil");
    expect(buildQuery("Rua Vergueiro, 1000 - sao paulo", config.region)).toBe("Rua Vergueiro, 1000 - sao paulo");
  });

  it("converte a resposta do Nominatim em coordenadas", async () => {
    let calledUrl = "";
    let userAgent = "";
    const fakeFetch = (async (url: URL, init: RequestInit) => {
      calledUrl = String(url);
      userAgent = new Headers(init.headers).get("user-agent") ?? "";
      return Response.json([{ lat: "-23.5735", lon: "-46.6402" }]);
    }) as unknown as typeof fetch;
    expect(await geocodeAddress("Rua Vergueiro, 1000", config, fakeFetch)).toEqual({ lat: -23.5735, lng: -46.6402 });
    expect(calledUrl).toContain("countrycodes=br");
    expect(decodeURIComponent(calledUrl.replace(/\+/g, " "))).toContain("Rua Vergueiro, 1000, São Paulo");
    expect(userAgent).toBe("teste");
  });

  it("nunca lança: sem resultado, HTTP de erro ou falha de rede viram undefined", async () => {
    const empty = (async () => Response.json([])) as unknown as typeof fetch;
    const error = (async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    const network = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const f of [empty, error, network]) expect(await geocodeAddress("Rua X, 1", config, f)).toBeUndefined();
    spy.mockRestore();
  });

  it("GEOCODING=off desliga", async () => {
    expect(geocodingConfig()).toBeUndefined();
    expect(await geocodeAddress("Rua X, 1")).toBeUndefined();
  });
});
