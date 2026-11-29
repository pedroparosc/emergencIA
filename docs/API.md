# Referência da API

Base: `https://SEU-PROJETO.vercel.app` (ou `http://localhost:3000`). Todas as respostas são JSON,
salvo onde indicado. Os tipos citados estão em
[`src/lib/domain/types.ts`](../src/lib/domain/types.ts).

| Método | Rota | Autenticação | Uso |
|--------|------|--------------|-----|
| GET | `/api/whatsapp/webhook` | `hub.verify_token` | Verificação do webhook pela Meta |
| POST | `/api/whatsapp/webhook` | Assinatura `X-Hub-Signature-256` | Mensagens do WhatsApp |
| POST | `/api/simulator` | — (desligável) | Envia mensagem no simulador |
| GET | `/api/simulator?sessionId=` | — (desligável) | Busca mensagens assíncronas do simulador |
| GET | `/api/alerts` | Token do painel | Lista chamados |
| GET | `/api/alerts/:id` | Token do painel | Detalhe de um chamado |
| PATCH | `/api/alerts/:id` | Token do painel | Muda o status de um chamado |
| GET | `/api/hospitals/nearest` | — | Hospitais com PS mais próximos |
| GET | `/api/health` | — | Diagnóstico da configuração |

**Token do painel:** `Authorization: Bearer <DASHBOARD_TOKEN>` ou cabeçalho
`x-dashboard-token: <DASHBOARD_TOKEN>`. Se `DASHBOARD_TOKEN` não estiver definido, o acesso é
livre **só em desenvolvimento**; em produção as rotas respondem `503`
(`{"code":"DASHBOARD_NOT_CONFIGURED"}`) até a variável ser configurada.

---

## Webhook do WhatsApp

### `GET /api/whatsapp/webhook`

Handshake da Meta. Query: `hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`.

- `200 text/plain`: devolve o `hub.challenge` quando o token confere.
- `403`: token inválido.

### `POST /api/whatsapp/webhook`

Recebe o payload padrão da WhatsApp Cloud API (`object: "whatsapp_business_account"`). Tipos de
mensagem tratados: `text`, `interactive` (`button_reply`/`list_reply`), `button` e `location`.
Outros tipos (áudio, imagem) são tratados como texto não reconhecido.

Fluxo: valida a assinatura → deduplica por `message.id` → responde `200` → processa depois da
resposta (`after()`) e envia as respostas pela Graph API.

- `200 { "received": 1, "processed": 1 }` (`processed: 0` = mensagem repetida)
- `401` assinatura inválida · `400` JSON inválido

---

## Simulador

### `POST /api/simulator`

```json
{
  "sessionId": "7f1c9d1e-3c1a-4c55-9a8e-0d6f2b0d6a11",
  "input": { "kind": "text", "text": "meu pai caiu da escada e não acorda" }
}
```

`sessionId`: 8 a 64 caracteres `[a-zA-Z0-9-]`, gerado no navegador. `input` (`IncomingMessage`):

| `kind` | Campos |
|--------|--------|
| `text` | `text` (1 a 1000 caracteres) |
| `choice` | `id` (id do botão ou da linha da lista), `title?` |
| `location` | `lat`, `lng`, `name?`, `address?` |

Resposta `200`:

```json
{
  "messages": [ { "kind": "text", "text": "🚨 *CASO GRAVE…" }, { "kind": "location_request", "text": "📍 …" } ],
  "step": "AGUARDANDO_LOCALIZACAO",
  "severity": "CRITICA",
  "alertId": null
}
```

`messages` é uma lista de `OutgoingMessage`:

| `kind` | Campos | No WhatsApp vira |
|--------|--------|------------------|
| `text` | `text` | mensagem de texto |
| `buttons` | `text`, `buttons[{id,title}]` (até 3) | botões de resposta rápida |
| `list` | `text`, `buttonLabel`, `rows[{id,title,description?}]` (até 10) | lista interativa |
| `location_request` | `text` | botão nativo "Enviar localização" |

Erros: `400` corpo inválido (com `issues` do Zod) · `404` simulador desativado (padrão em
produção; ligue com `ENABLE_SIMULATOR=true`) · `429` limite de mensagens por IP (cabeçalho
`Retry-After`).

Acima de `SIMULATOR_MAX_ALERTS_PER_HOUR` chamados por IP, a conversa continua mas nenhum chamado
é aberto (o bot avisa e reforça o 192). Chamados do simulador têm `channel: "simulator"`, ficam
ocultos por padrão no painel e chegam ao `HOSPITAL_WEBHOOK_URL` com `"simulated": true`.

### `GET /api/simulator?sessionId=...`

Retorna e esvazia a fila de mensagens assíncronas (ex.: mudança de status feita pelo hospital):
`{ "messages": OutgoingMessage[] }`. O simulador consulta a cada 4 s enquanto há chamado aberto.
Limite: `SIMULATOR_MAX_POLLS_PER_MINUTE` por IP (`429`).

---

## Chamados

### `GET /api/alerts?limit=50`

`limit` entre 1 e 200 (padrão 50). Resposta: `{ "alerts": EmergencyAlert[] }`, com os mais
recentes primeiro.

```json
{
  "id": "EMG-4F7K2",
  "createdAt": 1762693473721,
  "updatedAt": 1762693473721,
  "status": "NOVO",
  "severity": "CRITICA",
  "context": "DOMESTICO",
  "incidentType": "QUEDA",
  "reasons": ["Relato de vítima inconsciente"],
  "location": { "lat": -23.5614, "lng": -46.6559, "source": "gps" },
  "hospital": { "id": "hc-fmusp", "name": "Hospital das Clínicas (FMUSP)", "distanceKm": 1.44, "...": "..." },
  "channel": "whatsapp",
  "contact": "5511999990000",
  "sessionId": "whatsapp:5511999990000",
  "notes": [{ "at": 1762693500000, "text": "Usuário relatou PIORA da vítima." }]
}
```

### `GET /api/alerts/:id`

`200 { "alert": EmergencyAlert }` · `404` não encontrado.

### `PATCH /api/alerts/:id`

```json
{ "status": "A_CAMINHO" }
```

`status` ∈ `NOVO`, `VISUALIZADO`, `A_CAMINHO`, `FINALIZADO`, `CANCELADO`. A cada mudança o
usuário recebe uma mensagem (WhatsApp ou fila do simulador).
`200 { "alert": … }` · `400` status inválido · `404` não encontrado.

---

## Hospitais

### `GET /api/hospitals/nearest?lat=-23.56&lng=-46.65&limit=3`

`limit` entre 1 e 10. Resposta: `{ "hospitals": HospitalWithDistance[] }`, do mais próximo para o
mais distante, só hospitais com pronto-socorro. Distância em linha reta (Haversine), em km.

---

## Health

### `GET /api/health`

```json
{ "status": "ok", "store": "redis", "whatsapp": true, "webhookVerifyToken": true,
  "webhookSignature": true, "dashboardProtected": true, "dashboard": "token",
  "failClosed": true, "geocoding": true, "simulator": false,
  "ai": "perplexity/pplx-decider-v1.3:free", "time": "…" }
```

Mostra só se cada configuração existe, nunca os valores. `ai` traz o nome do modelo da IA da
triagem, ou `false` quando `OPENROUTER_API_KEY` não está definida.

---

## Serviço externo: IA da triagem

Quando `OPENROUTER_API_KEY` está definida, o orquestrador envia à
[OpenRouter Decisions API](https://openrouter.ai/docs/guides/features/decisions)
(`POST https://openrouter.ai/api/alpha/decisions`) os textos livres que as regras não
reconheceram, com três perguntas de escolha:

| Pergunta | Opções | Usada quando |
|----------|--------|--------------|
| `sinal_critico` | `nenhum`, `nao_respira`, `parada_cardiaca`, `inconsciente`, `labios_roxos`, `falta_de_ar`, `dor_no_peito`, `sangramento_intenso`, `convulsao`, `ferragens_ou_fogo` | `nenhum` < 50% (na dúvida, para cima) |
| `tipo_acidente` | os 11 tipos de acidente + `INDEFINIDO` | Probabilidade ≥ 60% |
| `contexto` | `TRANSITO`, `DOMESTICO`, `INDEFINIDO` | Probabilidade ≥ 60% |

Só vão para a IA textos com 3 palavras ou mais que não sejam comando, não tenham sinal crítico
reconhecido pelas regras e não sejam um endereço digitado. Nenhum dado além do texto é enviado
(sem telefone, sem localização). Tempo máximo de 4 s; em erro, recusa ou demora, a conversa segue
só pelas regras.

---

## Integração para hospitais (`HOSPITAL_WEBHOOK_URL`)

Se definido, cada chamado gera um `POST` com timeout de 5 s:

```json
{ "event": "alert.created", "alert": { "...EmergencyAlert" } }
```

Notas de piora geram `{ "event": "alert.updated", "update": "Usuário relatou PIORA da vítima.", "alert": { … } }`.
