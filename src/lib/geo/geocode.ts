/**
 * Geocodificação: endereço digitado → coordenadas (componente C7).
 *
 * Quando o usuário não consegue mandar o 📍 do WhatsApp e digita o endereço, convertemos o texto
 * em latitude/longitude para escolher o hospital MAIS PRÓXIMO, em vez de mandar tudo para um
 * hospital fixo de referência.
 *
 * Provedor padrão: Nominatim (OpenStreetMap) — gratuito e sem chave. Pela política de uso dele
 * (https://operations.osmfoundation.org/policies/nominatim/) é preciso um User-Agent que
 * identifique a aplicação e no máximo ~1 requisição por segundo; para volume real, aponte
 * GEOCODING_URL para uma instância própria ou um provedor pago compatível.
 *
 * A função NUNCA lança erro: em emergência, falha de rede/timeout só significa "não encontrado"
 * e o chamado segue para o hospital de referência.
 */
import { geocodingConfig, type GeocodingConfig } from "@/lib/config";
import type { GeoPoint } from "@/lib/domain/types";
import { isValidPoint } from "./distance";
import { normalize } from "@/lib/triage/nlu";

interface NominatimResult {
  lat?: string;
  lon?: string;
}

/** Acrescenta a região à busca, a menos que o endereço já cite a cidade. */
export function buildQuery(address: string, region: string): string {
  const city = normalize(region.split(",")[0] ?? "");
  return city && normalize(address).includes(city) ? address : `${address}, ${region}`;
}

/**
 * Busca as coordenadas de um endereço.
 * @returns o ponto encontrado, ou `undefined` (não encontrado, desligado, erro ou timeout)
 */
export async function geocodeAddress(
  address: string,
  config: GeocodingConfig | undefined = geocodingConfig(),
  fetchImpl: typeof fetch = fetch,
): Promise<GeoPoint | undefined> {
  if (!config || address.trim().length === 0) return undefined;
  const url = new URL(config.url);
  url.searchParams.set("q", buildQuery(address.trim(), config.region));
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  if (config.countryCode) url.searchParams.set("countrycodes", config.countryCode);

  try {
    const res = await fetchImpl(url, {
      headers: { "User-Agent": config.userAgent, "Accept-Language": "pt-BR" },
      signal: AbortSignal.timeout(config.timeoutMs),
    });
    if (!res.ok) {
      console.error(`[geocode] HTTP ${res.status}`);
      return undefined;
    }
    const [first] = (await res.json()) as NominatimResult[];
    const point = { lat: Number(first?.lat), lng: Number(first?.lon) };
    return isValidPoint(point) ? point : undefined;
  } catch (error) {
    console.error("[geocode] Falha ao geocodificar endereço:", error);
    return undefined;
  }
}
