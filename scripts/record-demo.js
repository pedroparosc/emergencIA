// Grava o vídeo de demonstração do emergencIA: simulador do WhatsApp ("celular", à esquerda) e
// painel do hospital (à direita), com legendas de cada etapa. Três casos:
//   1. grave, com GPS; 2. relato que só a IA entende + endereço digitado; 3. leve, com negação.
//
// Pré-requisitos: Google Chrome, playwright-core (npm i --no-save playwright-core), ffmpeg no PATH
// (ou o caminho em FFMPEG) e internet (mapa, geocodificação e IA).
// O app precisa rodar em http://localhost:3100 com o banco EM MEMÓRIA e vazio, sem DASHBOARD_TOKEN
// e com OPENROUTER_API_KEY. Variáveis vazias vencem o .env.local, para nunca gravar em produção:
//   npm run build
//   DASHBOARD_TOKEN= KV_REST_API_URL= KV_REST_API_TOKEN= ALLOW_INSECURE_DEFAULTS=true \
//   ENABLE_SIMULATOR=true SIMULATOR_MAX_MESSAGES_PER_MINUTE=500 SIMULATOR_MAX_POLLS_PER_MINUTE=500 \
//   npx next start -p 3100
// Gravar: node scripts/record-demo.js /pasta/temporaria docs/demo/emergencia-demo.mp4
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const BASE = 'http://localhost:3100';
const W = 1600, H = 900, SCALE = 1.2; // 1600x900 na página, 1920x1080 no vídeo
const [outDir, outFile] = process.argv.slice(2);
if (!outDir || !outFile) throw new Error('Uso: node scripts/record-demo.js <pasta temporária> <saida.mp4>');

const STAGE = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box} body{margin:0;width:${W}px;height:${H}px;overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    background:linear-gradient(135deg,#1b1f2a,#2a1218);color:#fff}
  #cap{height:96px;display:flex;align-items:center;gap:16px;padding:0 28px}
  #cap .step{background:#c8102e;border-radius:999px;padding:6px 14px;font-weight:800;font-size:18px;white-space:nowrap}
  #cap .txt{font-size:26px;font-weight:600;line-height:1.25}
  #row{display:flex;gap:24px;padding:0 24px}
  .lbl{font-size:14px;opacity:.75;margin:0 0 6px 4px;letter-spacing:.04em;text-transform:uppercase}
  #phone{width:390px;height:760px;border:0;border-radius:28px;background:#fff;box-shadow:0 0 0 10px #0b0d12,0 20px 50px rgba(0,0,0,.5)}
  #dash{width:1138px;height:760px;border:0;border-radius:14px;background:#fff;box-shadow:0 20px 50px rgba(0,0,0,.5)}
  #card{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;
    background:linear-gradient(135deg,#c8102e,#7a0a1c);transition:opacity .6s;z-index:10}
  #card h1{font-size:64px;margin:0 0 12px} #card p{font-size:26px;margin:6px 0;opacity:.95;max-width:1100px}
  .ring{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border:4px solid #ffcc00;border-radius:50%;
    pointer-events:none;z-index:20;animation:ring .7s ease-out forwards}
  @keyframes ring{from{transform:scale(.4);opacity:1}to{transform:scale(1.4);opacity:0}}
</style></head><body>
  <div id="cap"><span class="step" id="step">emergencIA</span><span class="txt" id="txt"></span></div>
  <div id="row">
    <div><p class="lbl">📱 Usuário — simulador do WhatsApp</p><iframe id="phone" allow="geolocation"></iframe></div>
    <div><p class="lbl">🏥 Hospital — painel de chamados</p><iframe id="dash"></iframe></div>
  </div>
  <div id="card"></div>
</body></html>`;

(async () => {
  const health = await (await fetch(BASE + '/api/health')).json();
  if (health.store !== 'memory' || !health.ai || !health.simulator) {
    throw new Error('Servidor fora do esperado (precisa de store=memory, IA e simulador): ' + JSON.stringify(health));
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: SCALE,
    geolocation: { latitude: -23.5614, longitude: -46.6559 }, // Av. Paulista, São Paulo
    permissions: ['geolocation'],
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  });
  const page = await context.newPage();
  const t0 = Date.now();
  const log = (m) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`);
  const wait = (ms) => page.waitForTimeout(ms);

  // O palco é servido na mesma origem do app: assim o GPS e o localStorage funcionam nos iframes.
  await page.route(BASE + '/__palco', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: STAGE }));
  await page.goto(BASE + '/__palco');

  // Captura quadro a quadro (bem mais nítida que o recordVideo do Playwright).
  const framesDir = path.join(outDir, 'frames');
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });
  const frames = [];
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = path.join(framesDir, `${String(frames.length).padStart(6, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const phone = page.frameLocator('#phone');
  const dash = page.frameLocator('#dash');

  const card = (html) => page.evaluate((h) => { const c = document.getElementById('card'); c.innerHTML = h; c.style.opacity = '1'; c.style.display = 'flex'; }, html);
  const hideCard = async () => { await page.evaluate(() => { document.getElementById('card').style.opacity = '0'; }); await wait(700); await page.evaluate(() => { document.getElementById('card').style.display = 'none'; }); };
  const caption = (step, text) => page.evaluate(([s, t]) => { document.getElementById('step').textContent = s; document.getElementById('txt').textContent = t; }, [step, text]);
  /** Clica mostrando um anel amarelo no ponto do clique (o vídeo headless não mostra o cursor). */
  const click = async (locator) => {
    await locator.waitFor({ state: 'visible' });
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (box) {
      await page.evaluate(([x, y]) => { const r = document.createElement('div'); r.className = 'ring'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 800); }, [box.x + box.width / 2, box.y + box.height / 2]);
    }
    await wait(450);
    await locator.click();
  };
  const scrollChat = (to) => phone.locator('.sim-log').evaluate((el, pos) => el.scrollTo({ top: pos === 'end' ? el.scrollHeight : pos, behavior: 'smooth' }), to);
  const botIdle = () => phone.locator('.typing').waitFor({ state: 'detached' });

  /** Rola o chat até a última mensagem do bot que contém o texto. */
  const showBubble = (text) => phone.locator('.sim-log').evaluate((el, t) => {
    const b = [...el.querySelectorAll('.bubble.bot')].filter((x) => x.textContent.includes(t)).pop();
    if (b) el.scrollTo({ top: el.scrollTop + b.getBoundingClientRect().top - el.getBoundingClientRect().top - 8, behavior: 'smooth' });
  }, text);
  const say = async (text) => {
    await click(phone.locator('#sim-text'));
    await phone.locator('#sim-text').pressSequentially(text, { delay: 55 });
    await wait(600);
    await click(phone.getByRole('button', { name: 'Enviar', exact: true }));
    await wait(200);
    await botIdle();
  };

  // ---------------- Abertura ----------------
  await card('<h1>🚑 emergencIA</h1><p>Primeiros socorros por conversa, com acionamento automático do hospital mais próximo</p><p style="opacity:.8;font-size:22px">Demonstração do protótipo · FMU Tech Inovação 2026.2</p>');
  await page.evaluate((b) => { document.getElementById('phone').src = b + '/'; document.getElementById('dash').src = b + '/hospital'; }, BASE);
  await dash.getByRole('button', { name: /Simulações/ }).waitFor();
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * SCALE, maxHeight: H * SCALE });
  await wait(4500);
  await hideCard();
  log('abertura');

  // ---------------- Página inicial e painel ----------------
  await caption('Web mobile', 'Página do serviço no celular: nada para instalar, com acesso ao simulador e ao 192');
  await wait(3500);
  await caption('Painel', 'No hospital, os chamados de simulação ficam separados dos reais: aqui ligamos a exibição');
  await wait(1500);
  await click(dash.getByRole('button', { name: /Simulações/ }).first());
  await wait(2500);
  await click(phone.getByRole('link', { name: /Testar no simulador/ }));
  await phone.locator('#sim-text').waitFor();
  await wait(1000);
  log('home');

  // ---------------- Caso 1: grave, com GPS ----------------
  await caption('1 · Relato', 'O usuário descreve o acidente com as próprias palavras');
  await wait(1000);
  await say('Meu pai caiu da escada e não acorda');
  await caption('2 · Triagem', 'Queda + vítima desacordada → gravidade CRÍTICA, sem perder tempo com perguntas');
  await showBubble('CASO GRAVE');
  await wait(5000);
  await caption('3 · Orientação', 'Instruções imediatas: checar a respiração, posição lateral ou massagem cardíaca (RCP)');
  await showBubble('Vítima desacordada');
  await wait(7000);
  await caption('4 · Localização', 'O bot pede a localização, com consentimento para compartilhar com o hospital');
  await scrollChat('end');
  await wait(4500);
  await click(phone.getByRole('button', { name: '📍 Enviar localização' }));
  await phone.getByText(/Chamado aberto/).waitFor();
  await botIdle();
  await caption('5 · Chamado aberto', 'O hospital mais próximo é acionado e o usuário recebe o protocolo');
  await showBubble('Chamado aberto');
  await wait(6000);
  log('chamado 1');

  await caption('6 · Hospital', 'O chamado chega ao painel em segundos: gravidade, motivo, mapa, rota e contato');
  await dash.locator('.alert-item').first().waitFor({ timeout: 15000 });
  await dash.locator('iframe.map').waitFor();
  await wait(8000);
  await caption('7 · Resposta', 'O hospital confirma o envio da equipe…');
  await wait(1000);
  await click(dash.getByRole('button', { name: /Equipe a caminho/ }));
  await phone.getByText('Equipe a caminho!').waitFor({ timeout: 15000 });
  await caption('7 · Resposta', '…e a família é avisada na hora, na própria conversa');
  await showBubble('Equipe a caminho!');
  await wait(6000);
  log('status');

  // ---------------- Caso 2: IA + endereço digitado ----------------
  await caption('IA na triagem', 'E se a pessoa escrever de um jeito que as regras não reconhecem?');
  await click(phone.getByRole('button', { name: 'Reiniciar' }));
  await wait(1500);
  await say('Meu avô tá todo mole no sofá, não fala nada');
  await phone.getByText(/identificado pela IA/).waitFor({ timeout: 10000 });
  await caption('IA na triagem', 'A IA entende o relato e identifica uma vítima inconsciente → gravidade CRÍTICA');
  await showBubble('CASO GRAVE');
  await wait(7000);
  await caption('Sem GPS', 'Não consegue enviar a localização? Basta digitar o endereço');
  await scrollChat('end');
  await wait(2000);
  await say('Rua Domingos de Morais, 2564, Vila Mariana');
  await phone.getByText(/de forma/).waitFor({ timeout: 10000 });
  await caption('Sem GPS', 'O endereço vira um ponto aproximado no mapa, e o hospital mais próximo dali é acionado');
  await showBubble('Chamado aberto');
  await wait(5000);
  await dash.locator('.alert-item').nth(1).waitFor({ timeout: 15000 });
  await click(dash.locator('.alert-item', { hasText: 'NOVO' }).or(dash.locator('.alert-item', { hasText: 'Novo' })).first());
  await caption('Sem GPS', 'O hospital vê o aviso de localização aproximada e o motivo identificado pela IA');
  await dash.getByText(/calculada a partir do endereço/).waitFor({ timeout: 10000 });
  await wait(7500);
  log('IA e endereço');

  // ---------------- Caso 3: leve, com negação ----------------
  await caption('Caso leve', 'Nem todo caso vira chamado, e o bot entende a negação: “não está sangrando muito”');
  await click(phone.getByRole('button', { name: 'Reiniciar' }));
  await wait(1000);
  await say('Cortei o dedo com uma faca, mas não está sangrando muito');
  await wait(3000);
  await caption('Caso leve', 'Sem sinal de risco, a triagem segue com perguntas rápidas de sim/não');
  for (const answer of ['✅ Sim', '❌ Não', '❌ Não', '❌ Não']) {
    await click(phone.locator('.bubble-actions button:not([disabled])', { hasText: answer }).last());
    await wait(200);
    await botIdle();
    await wait(1800);
  }
  await caption('Caso leve', 'Gravidade BAIXA: cuidados em casa e sinais de alerta. Se piorar, um toque aciona o hospital');
  await showBubble('Gravidade');
  await wait(6000);
  await scrollChat('end');
  await wait(3500);
  log('caso leve');

  // ---------------- Encerramento ----------------
  await card('<h1>🚑 emergencIA</h1><p>Orienta · Avalia a gravidade · Aciona o hospital mais próximo com a localização</p><p style="font-size:28px;font-weight:700;margin-top:24px">emergenc-ia-gules.vercel.app</p><p style="font-size:20px;opacity:.85">github.com/pedroparosc/emergencIA</p><p style="font-size:20px;opacity:.85;margin-top:28px">⚠️ Protótipo acadêmico. Em emergência, ligue 192 (SAMU) ou 193 (Bombeiros).</p>');
  await wait(5000);
  const end = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  log(`fim (${frames.length} quadros)`);

  await context.close();
  await browser.close();

  // Monta o vídeo respeitando o tempo real de cada quadro.
  const list = frames.map((f, i) => {
    const next = frames[i + 1]?.at ?? end;
    return `file '${f.file.replace(/\\/g, '/')}'\nduration ${Math.max(0.001, next - f.at).toFixed(4)}`;
  });
  list.push(`file '${frames[frames.length - 1].file.replace(/\\/g, '/')}'`);
  const listFile = path.join(outDir, 'frames.txt');
  fs.writeFileSync(listFile, list.join('\n'));
  execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
    '-vf', `scale=${W * SCALE}:${H * SCALE}:out_color_matrix=bt709:out_range=tv,fps=30,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '21',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', outFile], { stdio: 'inherit' });
  console.log('Vídeo salvo em', outFile);
})().catch((e) => { console.error(e); process.exit(1); });
