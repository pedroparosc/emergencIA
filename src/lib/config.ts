/**
 * Configuração tipada a partir das variáveis de ambiente (componente C13).
 *
 * Todas as variáveis são opcionais em desenvolvimento. Documentação completa de cada uma em
 * `.env.example` e docs/DEPLOY_VERCEL.md. Use as funções (e não `process.env` direto) para que
 * os testes possam alterar o ambiente entre um caso e outro.
 */

/** Lê uma variável de ambiente, tratando string vazia como ausente. */
function env(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

export interface WhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
  apiVersion: string;
}

/** Credenciais do WhatsApp Cloud API, ou `undefined` se não configurado. */
export function whatsappConfig(): WhatsAppConfig | undefined {
  const accessToken = env("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = env("WHATSAPP_PHONE_NUMBER_ID");
  if (!accessToken || !phoneNumberId) return undefined;
  return { accessToken, phoneNumberId, apiVersion: env("WHATSAPP_API_VERSION") ?? "v23.0" };
}

/** Token que a Meta envia no handshake do webhook (hub.verify_token). */
export const whatsappVerifyToken = (): string | undefined => env("WHATSAPP_VERIFY_TOKEN");

/** App Secret usado para validar a assinatura X-Hub-Signature-256. */
export const whatsappAppSecret = (): string | undefined => env("WHATSAPP_APP_SECRET");

export interface RedisConfig {
  url: string;
  token: string;
}

/**
 * Credenciais do Upstash Redis. Aceita os nomes criados pela integração da Vercel (KV_REST_API_*)
 * ou os nomes padrão do Upstash (UPSTASH_REDIS_REST_*).
 */
export function redisConfig(): RedisConfig | undefined {
  const url = env("KV_REST_API_URL") ?? env("UPSTASH_REDIS_REST_URL");
  const token = env("KV_REST_API_TOKEN") ?? env("UPSTASH_REDIS_REST_TOKEN");
  return url && token ? { url, token } : undefined;
}

/** Modelo de decisão usado quando OPENROUTER_MODEL não está definido. */
export const DEFAULT_AI_MODEL = "perplexity/pplx-decider-v1.3:free";

export interface AiConfig {
  apiKey: string;
  model: string;
}

/**
 * IA da triagem (OpenRouter Decisions API). Sem OPENROUTER_API_KEY, a triagem usa só as regras
 * por palavras-chave, exatamente como antes.
 */
export function aiConfig(): AiConfig | undefined {
  const apiKey = env("OPENROUTER_API_KEY");
  if (!apiKey) return undefined;
  return { apiKey, model: env("OPENROUTER_MODEL") ?? DEFAULT_AI_MODEL };
}

/* -------------------------------------------------------------------------- */
/* Modo seguro                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Rodando em produção? Vale para `next start` e para TODO deploy na Vercel (inclusive Preview,
 * que também tem URL pública). `next dev` e os testes não contam como produção.
 */
export const isProduction = (): boolean => process.env.NODE_ENV === "production";

/**
 * Em produção, a falta de um segredo BLOQUEIA o recurso (fail-closed) em vez de deixá-lo aberto:
 * sem DASHBOARD_TOKEN o painel responde 503; sem WHATSAPP_APP_SECRET o webhook recusa mensagens.
 * ALLOW_INSECURE_DEFAULTS=true desliga essa trava — use só em ambiente local/fechado, nunca numa
 * URL pública.
 */
export const failClosed = (): boolean => isProduction() && env("ALLOW_INSECURE_DEFAULTS") !== "true";

/** Token do painel do hospital. `undefined` = painel aberto (só fora de produção). */
export const dashboardToken = (): string | undefined => env("DASHBOARD_TOKEN");

/** WhatsApp que recebe cópia de todos os chamados (demonstração). */
export const hospitalNotifyWhatsApp = (): string | undefined => env("HOSPITAL_NOTIFY_WHATSAPP");

/** URL que recebe um POST JSON com cada chamado novo. */
export const hospitalWebhookUrl = (): string | undefined => env("HOSPITAL_WEBHOOK_URL");

/**
 * Simulador web ligado? Padrão: LIGADO em desenvolvimento e DESLIGADO em produção. Para usá-lo
 * numa demonstração publicada, defina ENABLE_SIMULATOR=true explicitamente.
 */
export function simulatorEnabled(): boolean {
  const value = env("ENABLE_SIMULATOR");
  if (value === undefined) return !isProduction();
  return value === "true";
}

/** Limites do simulador (por IP). Valores padrão pensados para uma demonstração. */
export const simulatorLimits = () => ({
  /** Mensagens enviadas por minuto. */
  messagesPerMinute: positiveInt(env("SIMULATOR_MAX_MESSAGES_PER_MINUTE"), 20),
  /** Consultas de mensagens pendentes (polling) por minuto. */
  pollsPerMinute: positiveInt(env("SIMULATOR_MAX_POLLS_PER_MINUTE"), 60),
  /** Chamados abertos por hora. */
  alertsPerHour: positiveInt(env("SIMULATOR_MAX_ALERTS_PER_HOUR"), 3),
});

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/* -------------------------------------------------------------------------- */
/* Geocodificação (endereço digitado → coordenadas)                           */
/* -------------------------------------------------------------------------- */

export interface GeocodingConfig {
  /** Endpoint de busca compatível com o Nominatim (OpenStreetMap). */
  url: string;
  /** Identificação exigida pela política de uso do Nominatim. */
  userAgent: string;
  /** Texto acrescentado à busca para restringir a região (ex.: "São Paulo, SP, Brasil"). */
  region: string;
  /** Código de país ISO (ex.: "br"). */
  countryCode: string;
  timeoutMs: number;
}

/** Configuração do geocodificador, ou `undefined` se GEOCODING=off. */
export function geocodingConfig(): GeocodingConfig | undefined {
  if (env("GEOCODING") === "off") return undefined;
  return {
    url: env("GEOCODING_URL") ?? "https://nominatim.openstreetmap.org/search",
    userAgent: env("GEOCODING_USER_AGENT") ?? "emergencIA/0.1 (projeto academico)",
    region: env("GEOCODING_REGION") ?? "São Paulo, SP, Brasil",
    countryCode: env("GEOCODING_COUNTRY") ?? "br",
    timeoutMs: positiveInt(env("GEOCODING_TIMEOUT_MS"), 3000),
  };
}
