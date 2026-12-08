# Apresentação — emergencIA (FMU Tech Inovação 2026.2)

Texto oficial da proposta: [PROPOSTA.md](PROPOSTA.md).

Material de apoio para a equipe apresentar o projeto: pitch, roteiro de slides com falas,
demonstração ao vivo com plano B, perguntas prováveis da banca e checklist.

> ⚠️ **Pendente — alinhamento ao edital (itens 2 e 4).** O PDF do edital está no SharePoint da
> FMU, que exige login institucional e não pôde ser lido durante a preparação deste material.
> Cole o texto dos itens 2 e 4 na [seção 6](#6-alinhamento-ao-edital-itens-2-e-4) (ou envie para
> quem está mantendo o projeto) para ajustar os slides aos critérios exatos.

---

## 1. Pitch de 30 segundos

> "Quando acontece um acidente em casa ou no trânsito, quem está do lado não sabe o que fazer e
> perde minutos preciosos. O **emergencIA** é um assistente de conversa pensado para o **WhatsApp**,
> o app que todo brasileiro já tem, que orienta os primeiros socorros passo a passo, avalia a gravidade com
> poucas perguntas e, nos casos graves, **aciona automaticamente o hospital mais próximo com a
> localização da vítima**. Sem baixar nada, sem cadastro, sem precisar explicar tudo por telefone."

## 2. Roteiro de slides (≈ 10 min + demo)

| # | Slide | Conteúdo | Fala-chave | Tempo |
|---|-------|----------|-----------|-------|
| 1 | **Capa** | Nome, logo 🚑, equipe, curso, semestre, FMU Tech Inovação 2026.2 | "Somos [equipe] e vamos apresentar o emergencIA." | 0:20 |
| 2 | **O problema** | Acidentes domésticos e de trânsito; testemunhas leigas; minutos iniciais decisivos; ligação difícil sob estresse (endereço, o que aconteceu) | "Nos primeiros minutos, quem está do lado é quem pode salvar, mas quase ninguém sabe o que fazer." | 1:00 |
| 3 | **Dados** | 2 ou 3 números com fonte oficial (ver [§2.1](#21-dados-para-o-slide-2-e-3)) | "Isso não é raro: …" | 0:40 |
| 4 | **A solução** | Print do chat (simulador) + 3 passos: conte → responda → receba ajuda | Pitch de 30 s | 0:50 |
| 5 | **Como avalia a gravidade** | 4 níveis (🔴🟠🟡🟢) e o que acontece em cada um; sinais críticos pulam direto para o chamado | "Inspirado no Protocolo de Manchester, simplificado para leigos." | 1:00 |
| 6 | **Chamado automático** | Fluxo: localização → hospital mais próximo → painel do hospital → "equipe a caminho" volta ao usuário | "O hospital recebe gravidade, tipo, localização e telefone em segundos." | 0:50 |
| 7 | **DEMO ao vivo** | Ver [§3](#3-roteiro-da-demonstração-ao-vivo) | — | 3:00 |
| 8 | **Tecnologia** | Diagrama de arquitetura (development_plan.md §1); Next.js + Upstash Redis + Vercel + IA via OpenRouter; integração com a WhatsApp Cloud API pronta | "Uma base de código para o bot, o site e o painel, com deploy automático." | 1:00 |
| 9 | **Qualidade e segurança** | 169 testes automatizados; assinatura do webhook; LGPD (consentimento, dados mínimos, expiração); conteúdo baseado em protocolos oficiais | "Em saúde, previsível é melhor que criativo: usamos regras auditáveis." | 0:50 |
| 10 | **Impacto e público** | Famílias, idosos, cuidadores, motoristas e motociclistas; hospitais ganham informação antes da chegada | "Menos tempo perdido, mais informação para quem vai atender." | 0:40 |
| 11 | **Limitações e próximos passos** | Liberar o WhatsApp (a Meta exige verificação da empresa com CNPJ); integração oficial com a Regulação do SAMU 192; base CNES/DataSUS; IA para áudio transcrito; validação com profissionais de saúde | "Sabemos o que falta, e esse é o roadmap." | 0:50 |
| 12 | **Encerramento** | QR code para o site/simulador; agradecimento | "Testem agora pelo QR code." | 0:20 |

**Dicas de design dos slides:** fundo claro, vermelho `#c8102e` como cor de destaque (a mesma do
app), pouco texto (no máximo 6 linhas por slide), prints reais do simulador e do painel e, no slide
12, um QR code apontando para a URL da Vercel.

### 2.1 Dados para os slides 2 e 3

Use **dados oficiais com fonte e ano no rodapé do slide**. A banca costuma perguntar de onde vêm
os números. Fontes sugeridas para pesquisar:

- **DATASUS / SIM** (Sistema de Informações sobre Mortalidade): óbitos por acidentes de
  transporte e por quedas, afogamentos, queimaduras etc.
- **Ministério da Saúde**: boletins sobre acidentes domésticos com crianças e idosos.
- **ONSV** (Observatório Nacional de Segurança Viária): números de trânsito.
- **SAMU 192 / Ministério da Saúde**: volume de chamados e tempo-resposta.
- **Pesquisas TIC Domicílios (Cetic.br)**: uso de WhatsApp no Brasil, que justifica o canal.

> ✏️ Não use números sem conferir a fonte e o ano.

## 3. Roteiro da demonstração ao vivo

**Preparação (antes de subir no palco):** painel `/hospital` aberto e logado numa aba do notebook
projetado, com o botão **🧪 Simulações** ligado (vermelho), senão os chamados do simulador não
aparecem; simulador `/simulador` aberto em outra aba (ou no celular espelhado), já reiniciado;
`/api/health` conferido (`simulator: true`).

> ⚠️ **Limite do simulador:** 3 chamados por hora por conexão de internet (IP). No Wi-Fi da
> faculdade, o ensaio e o público podem gastar esse limite. Use a internet do celular (4G/5G) na
> demo e não abra chamados nela na hora anterior, ou aumente `SIMULATOR_MAX_ALERTS_PER_HOUR` na Vercel.

> A demonstração é feita no **simulador web**, que usa exatamente o mesmo motor de triagem, IA e
> chamados do bot do WhatsApp. O canal WhatsApp está integrado, mas a Meta só libera o envio de
> mensagens depois da verificação da empresa (CNPJ). Ver a pergunta sobre isso na [§5](#5-perguntas-prováveis-da-banca).

| Tempo | Ação | O que falar |
|-------|------|-------------|
| 0:00 | No simulador, enviar: **"meu pai caiu da escada e não acorda"** | "Vou escrever como uma pessoa assustada escreveria." |
| 0:15 | Mostrar a resposta: 🚨 caso grave + instruções imediatas + pedido de 📍 | "Ele identificou a queda e um sinal crítico, a pessoa desacordada, e pulou as perguntas." |
| 0:45 | Tocar em **Enviar localização** (ou *Usar local de demonstração*, se o GPS falhar) | "Ao enviar, o usuário autoriza o compartilhamento: é a parte de LGPD." |
| 1:00 | Mostrar a confirmação **"Chamado aberto: EMG-XXXXX"** + passo a passo | "Ele escolheu o hospital mais próximo e gerou um protocolo." |
| 1:15 | Virar para o **painel do hospital**: chamado novo piscando, mapa, gravidade, motivos | "Do lado do hospital, o chamado chega com tudo que a equipe precisa." |
| 1:45 | Clicar em **🚑 Equipe a caminho** | — |
| 1:55 | Voltar ao simulador: **"Equipe a caminho!"** | "E a família é avisada na hora." |
| 2:10 | (Se houver tempo) Caso leve: **"cortei o dedo com faca"** → responder → cuidados em casa | "Nem todo caso vira chamado: aqui ele orienta e ensina os sinais de alerta." |
| 3:00 | Fim | — |

**Plano B (sem internet ou site fora do ar):**
1. Rodar localmente (`npm run dev`) no notebook e usar `http://localhost:3000/simulador` com o
   botão *"Usar local de demonstração"*, que não depende do GPS.
2. Último recurso: **vídeo gravado**. Há um vídeo de 2 min, sem áudio, com caso grave, IA com
   endereço digitado e caso leve em
   [`docs/demo/emergencia-demo.mp4`](demo/emergencia-demo.mp4), regravável com `scripts/record-demo.js`.

## 4. Divisão de falas (sugestão para 4 integrantes)

| Integrante | Slides | Responsabilidade extra |
|------------|--------|------------------------|
| A | 1–3 | Abertura e dados (confere as fontes) |
| B | 4–6 | Solução e gravidade |
| C | 7 | Demo ao vivo (opera o simulador e o painel) |
| D | 8–12 | Tecnologia, impacto, próximos passos e perguntas |

## 5. Perguntas prováveis da banca

| Pergunta | Resposta sugerida |
|----------|-------------------|
| **Isso substitui o SAMU?** | Não. O bot sempre recomenda ligar 192/193 nos casos graves. Ele ganha tempo: orienta enquanto a ajuda não chega e já entrega ao hospital a localização e a gravidade. A integração oficial com a Central de Regulação do SAMU depende de convênio com o poder público e está no roadmap. |
| **E se o bot errar a orientação?** | As orientações são regras fixas baseadas em materiais oficiais de primeiros socorros (Ministério da Saúde, Cruz Vermelha, diretrizes de RCP), não textos inventados por IA. Na dúvida o sistema classifica para cima, e há 169 testes automatizados. Antes de uso real, o conteúdo precisa ser validado por profissionais de saúde. |
| **Onde está a "IA"?** | Em duas camadas. A triagem é um sistema especialista baseado em regras, uma forma clássica de IA, com entendimento de linguagem natural por palavras-chave (entende "meu pai caiu e não acorda"). Quando a pessoa escreve de um jeito que as regras não reconhecem ("ele tá todo mole, não fala nada"), um **modelo de decisão** (Perplexity Decider, via OpenRouter) classifica o relato e devolve probabilidades: há sinal de risco de vida? que tipo de acidente? As regras continuam valendo primeiro, e se a IA falhar ou demorar a conversa segue normalmente. Áudio fica para a próxima etapa. |
| **E a LGPD?** | Consentimento explícito antes de pedir a localização, só os dados necessários (telefone, localização, respostas), sessões apagadas em 24 h e chamados em 30 dias, painel protegido por senha, webhook com assinatura. |
| **Por que WhatsApp e não um app?** | O WhatsApp está em praticamente todos os celulares do Brasil. Ninguém baixa um app no meio de uma emergência. |
| **Por que a demo é no simulador e não no WhatsApp?** | O bot está integrado à WhatsApp Cloud API da Meta: recebe as mensagens com assinatura verificada e envia as respostas. Mas a Meta bloqueia o envio para contas de empresas não verificadas, e a verificação exige CNPJ, que um projeto acadêmico não tem. O simulador usa o mesmo código de triagem, IA e chamados; com uma empresa verificada, o WhatsApp funciona sem mudar o código. |
| **Como o hospital recebe?** | Por um painel web em tempo real, opcionalmente por WhatsApp, e por integração via webhook com o sistema do hospital. |
| **E se não tiver GPS?** | A pessoa pode digitar o endereço, e o chamado vai assim mesmo para o hospital de referência. |
| **Quanto custa?** | No protótipo, zero: Vercel, Upstash e o número de teste da Meta são gratuitos. Em produção, a Meta cobra por conversa iniciada pela empresa; respostas a quem chama o bot têm custo baixo ou nulo. |
| **Como escala?** | Funções serverless escalam sozinhas. O gargalo seria o limite de mensagens da Meta, que sobe com a verificação do negócio. |
| **Hospital recebe trote?** | Cada chamado tem protocolo e o telefone do WhatsApp de quem abriu (não é anônimo), e o hospital pode cancelar o chamado no painel. |

## 6. Alinhamento ao edital (itens 2 e 4)

> **A preencher assim que o texto do edital estiver disponível.** Para cada exigência dos itens
> 2 e 4, indique onde o projeto atende e em qual slide isso aparece.

| Item do edital | Exigência (copiar do edital) | Como o emergencIA atende | Evidência | Slide |
|----------------|------------------------------|--------------------------|-----------|-------|
| 2.x | _…_ | _…_ | _…_ | _…_ |
| 4.x | _…_ | _…_ | _…_ | _…_ |

Evidências disponíveis para citar:
- **Produto funcionando:** URL da Vercel, simulador e painel; integração com o WhatsApp pronta, aguardando a verificação da empresa pela Meta.
- **Documentação:** `README.md`, `development_plan.md` (planejamento com fases, estimativas e
  checklist), `docs/` (deploy, API, arquitetura).
- **Qualidade:** `npm test` (169 testes), build automático na Vercel.
- **Gestão do projeto:** histórico de commits no GitHub e tarefas marcadas no plano.

## 7. Checklist do dia

- [ ] `/api/health` com `store: redis`, `simulator: true`, `dashboard: token` e o modelo em `ai`
- [ ] Simulador aberto e reiniciado (botão *Reiniciar*)
- [ ] Painel `/hospital` aberto e logado, com **🧪 Simulações** ligado; chamados de teste antigos finalizados
- [ ] Se usar o celular: carregado, espelhamento testado, modo "não perturbe" ligado
- [ ] Notebook na internet do celular, com menos de 3 chamados de simulação na última hora
- [ ] Vídeo da demo (plano B) no notebook, offline
- [ ] QR code do slide 12 testado
- [ ] Ensaio cronometrado feito pelo menos 2 vezes
