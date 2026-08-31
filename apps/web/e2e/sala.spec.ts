import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';

// Duas contas distintas, e não a mesma em duas janelas: a identity do token é
// o User.id, e o LiveKit exige identidade única por sala — entrar duas vezes
// com a mesma conta faz o servidor expulsar a primeira sessão.
const ANFITRIAO = { email: 'admin@mail.com', password: 'senha#123' };
const CONVIDADO = {
  email: 'e2e-convidado@mail.com',
  name: 'Convidado E2E',
  password: 'senha-de-teste-e2e',
};

async function entrarNaConta(
  page: Page,
  conta: { email: string; password: string },
): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Email').fill(conta.email);
  await page.getByLabel('Senha').fill(conta.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByLabel('Nome da reunião')).toBeVisible();
}

type SalaAberta = {
  paginaA: Page;
  paginaB: Page;
  slug: string;
  contextos: BrowserContext[];
};

async function abrirSalaComDuasPessoas(
  browser: Browser,
  request: APIRequestContext,
): Promise<SalaAberta> {
  // Idempotente: 409 significa que a conta já existe de uma execução anterior.
  await request.post('/api/auth/register', { data: CONVIDADO, failOnStatusCode: false });

  const contextoA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const contextoB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const paginaA = await contextoA.newPage();
  const paginaB = await contextoB.newPage();

  await entrarNaConta(paginaA, ANFITRIAO);
  await paginaA.getByLabel('Nome da reunião').fill('E2E');
  await paginaA.getByRole('button', { name: 'Criar reunião' }).click();
  await paginaA.waitForURL(/\/sala\/[a-z]{3}-[a-z]{4}-[a-z]{3}/);

  const slug = paginaA.url().split('/sala/')[1] ?? '';
  await paginaA.getByRole('button', { name: 'Entrar na sala' }).click();

  await entrarNaConta(paginaB, CONVIDADO);
  await paginaB.goto(`/sala/${slug}`);
  await paginaB.getByRole('button', { name: 'Entrar na sala' }).click();

  return { paginaA, paginaB, slug, contextos: [contextoA, contextoB] };
}

test('duas pessoas na mesma sala se veem', async ({ browser, request }) => {
  const { paginaA, paginaB, slug, contextos } = await abrirSalaComDuasPessoas(browser, request);
  expect(slug).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);

  // Cada lado precisa ver dois tiles: o próprio e o do outro. Se o SFU não
  // estivesse roteando, cada um veria apenas um.
  await expect(paginaA.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });
  await expect(paginaB.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  // E o vídeo do outro precisa estar decodificando quadros, não só montado.
  await expect
    .poll(
      async () =>
        paginaB
          .locator('[data-testid="tile-participante"] video')
          .last()
          .evaluate((v) => (v as HTMLVideoElement).videoWidth),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0);

  for (const c of contextos) await c.close();
});

test('cria uma sala, ela aparece na lista, e dá para remover', async ({ browser }) => {
  const contexto = await browser.newContext();
  const pagina = await contexto.newPage();
  await entrarNaConta(pagina, ANFITRIAO);

  // Cria pela home e volta.
  await pagina.getByLabel('Nome da reunião').fill('Sala Para Remover');
  await pagina.getByRole('button', { name: 'Criar reunião' }).click();
  await pagina.waitForURL(/\/sala\//);
  const slug = pagina.url().split('/sala/')[1] ?? '';
  await pagina.goto('/');

  // Aparece na lista "Suas salas".
  const card = pagina.getByRole('listitem').filter({ hasText: 'Sala Para Remover' });
  await expect(card).toBeVisible();

  // Remover exige confirmação.
  await card.getByRole('button', { name: /^Remover/ }).click();
  await pagina.getByRole('button', { name: 'Confirmar remoção' }).click();

  // Some da lista.
  await expect(
    pagina.getByRole('listitem').filter({ hasText: 'Sala Para Remover' }),
  ).toHaveCount(0, { timeout: 10_000 });

  // E o link para de funcionar: pedir token dá 404.
  const r = await pagina.request.post(`/api/rooms/${slug}/token`);
  expect(r.status()).toBe(404);

  await contexto.close();
});

test('sozinho na sala você vê a própria câmera', async ({ browser }) => {
  const contexto = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const pagina = await contexto.newPage();

  await entrarNaConta(pagina, ANFITRIAO);
  await pagina.getByLabel('Nome da reunião').fill('Sozinho');
  await pagina.getByRole('button', { name: 'Criar reunião' }).click();
  await pagina.waitForURL(/\/sala\//);
  await pagina.getByRole('button', { name: 'Entrar na sala' }).click();

  // Um tile, com vídeo decodificando de verdade — e não só as iniciais.
  await expect(pagina.getByTestId('tile-participante')).toHaveCount(1, { timeout: 45_000 });
  await expect(pagina.getByText(/Você é a única pessoa aqui/)).toBeVisible();

  await expect
    .poll(
      async () =>
        pagina
          .locator('[data-testid="tile-participante"] video')
          .first()
          .evaluate((v) => (v as HTMLVideoElement).videoWidth),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0);

  // O vídeo não pode passar por cima da barra de controles: sem altura
  // definida, ele assume o tamanho intrínseco do stream e cobre os botões.
  const tile = await pagina.getByTestId('tile-participante').boundingBox();
  const barra = await pagina.getByRole('contentinfo').boundingBox();
  expect(tile).not.toBeNull();
  expect(barra).not.toBeNull();
  expect((tile?.y ?? 0) + (tile?.height ?? 0)).toBeLessThanOrEqual(barra?.y ?? 0);

  await expect(pagina.getByRole('button', { name: 'Desligar microfone' })).toBeVisible();
  await expect(pagina.getByRole('button', { name: 'Desligar câmera' })).toBeVisible();

  await contexto.close();
});

test('toca um som quando alguém entra e quando alguém sai', async ({ browser, request }) => {
  await request.post('/api/auth/register', { data: CONVIDADO, failOnStatusCode: false });

  const contextoA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  // Instrumentação só do teste: conta quantos osciladores a página criou.
  // Cada aviso são duas notas, então dois osciladores por evento — contando
  // a própria entrada, a de quem chega e a saída de quem vai embora.
  await contextoA.addInitScript(() => {
    (window as unknown as { __notas: number }).__notas = 0;
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function criar(this: AudioContext) {
      (window as unknown as { __notas: number }).__notas += 1;
      return original.call(this);
    };
  });

  const paginaA = await contextoA.newPage();
  await entrarNaConta(paginaA, ANFITRIAO);
  await paginaA.getByLabel('Nome da reunião').fill('Sons');
  await paginaA.getByRole('button', { name: 'Criar reunião' }).click();
  await paginaA.waitForURL(/\/sala\//);
  const slug = paginaA.url().split('/sala/')[1] ?? '';
  await paginaA.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(paginaA.getByTestId('tile-participante')).toHaveCount(1, { timeout: 45_000 });

  const notas = async (): Promise<number> =>
    paginaA.evaluate(() => (window as unknown as { __notas: number }).__notas);

  // A própria entrada toca: é a confirmação de que você conectou.
  await expect.poll(notas, { timeout: 20_000 }).toBe(2);

  const contextoB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const paginaB = await contextoB.newPage();
  await entrarNaConta(paginaB, CONVIDADO);
  await paginaB.goto(`/sala/${slug}`);
  await paginaB.getByRole('button', { name: 'Entrar na sala' }).click();

  // Alguém entrou: mais duas notas.
  await expect.poll(notas, { timeout: 30_000 }).toBe(4);

  await contextoB.close();
  // Essa pessoa saiu: mais duas.
  await expect.poll(notas, { timeout: 30_000 }).toBe(6);

  await contextoA.close();
});

test('publica o vídeo em várias qualidades e com bitrate alto', async ({ browser, request }) => {
  await request.post('/api/auth/register', { data: CONVIDADO, failOnStatusCode: false });

  const contextoA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  // Guarda toda RTCPeerConnection criada para poder ler os encodings reais
  // negociados — é o estado do WebRTC, não uma cópia da nossa configuração.
  await contextoA.addInitScript(() => {
    (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs = [];
    const Original = RTCPeerConnection;
    class Rastreada extends Original {
      constructor(...args: ConstructorParameters<typeof RTCPeerConnection>) {
        super(...args);
        (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs.push(this);
      }
    }
    (window as unknown as { RTCPeerConnection: unknown }).RTCPeerConnection = Rastreada;
  });

  const paginaA = await contextoA.newPage();
  await entrarNaConta(paginaA, ANFITRIAO);
  await paginaA.getByLabel('Nome da reunião').fill('Bitrate');
  await paginaA.getByRole('button', { name: 'Criar reunião' }).click();
  await paginaA.waitForURL(/\/sala\//);
  const slug = paginaA.url().split('/sala/')[1] ?? '';
  await paginaA.getByRole('button', { name: 'Entrar na sala' }).click();

  const contextoB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const paginaB = await contextoB.newPage();
  await entrarNaConta(paginaB, CONVIDADO);
  await paginaB.goto(`/sala/${slug}`);
  await paginaB.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(paginaB.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  const camadas = async (): Promise<number[]> =>
    paginaA.evaluate(() => {
      const pcs = (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs;
      for (const pc of pcs) {
        const video = pc.getSenders().find((s) => s.track?.kind === 'video');
        const encodings = video?.getParameters().encodings ?? [];
        if (encodings.length > 0) return encodings.map((e) => e.maxBitrate ?? 0);
      }
      return [];
    });

  // Três camadas de simulcast: é o que permite ao SFU servir quem está com
  // internet ruim sem derrubar a qualidade de quem está bem.
  await expect.poll(camadas, { timeout: 30_000 }).not.toHaveLength(0);
  const encontradas = await camadas();

  // Pelo menos duas camadas: é o que permite ao SFU servir quem está com a
  // internet ruim sem derrubar a qualidade de quem está bem. Não fixamos o
  // número exato porque o SDK descarta camadas coladas na resolução da
  // câmera — aqui, com a câmera sintética do Chromium, saem duas.
  expect(encontradas.length).toBeGreaterThanOrEqual(2);

  // Teto alto na camada de cima e piso baixo na de baixo: é a faixa dentro da
  // qual o controle de congestionamento tem espaço para trabalhar.
  expect(Math.max(...encontradas)).toBeGreaterThanOrEqual(1_500_000);
  expect(Math.min(...encontradas.filter((b) => b > 0))).toBeLessThan(500_000);

  await contextoA.close();
  await contextoB.close();
});

test('apresenta a tela em Full HD', async ({ browser, request }) => {
  await request.post('/api/auth/register', { data: CONVIDADO, failOnStatusCode: false });

  const contextoA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  await contextoA.addInitScript(() => {
    (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs = [];
    const Original = RTCPeerConnection;
    class Rastreada extends Original {
      constructor(...args: ConstructorParameters<typeof RTCPeerConnection>) {
        super(...args);
        (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs.push(this);
      }
    }
    (window as unknown as { RTCPeerConnection: unknown }).RTCPeerConnection = Rastreada;
  });

  const paginaA = await contextoA.newPage();
  await entrarNaConta(paginaA, ANFITRIAO);
  await paginaA.getByLabel('Nome da reunião').fill('FullHD');
  await paginaA.getByRole('button', { name: 'Criar reunião' }).click();
  await paginaA.waitForURL(/\/sala\//);
  const slug = paginaA.url().split('/sala/')[1] ?? '';
  await paginaA.getByRole('button', { name: 'Entrar na sala' }).click();

  const contextoB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const paginaB = await contextoB.newPage();
  await entrarNaConta(paginaB, CONVIDADO);
  await paginaB.goto(`/sala/${slug}`);
  await paginaB.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(paginaB.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  await paginaA.getByRole('button', { name: 'Apresentar agora' }).click();
  await paginaA.getByRole('menuitem', { name: 'A tela inteira' }).click();
  await expect(paginaB.getByTestId('palco')).toBeVisible({ timeout: 30_000 });

  // Lê a track de tela publicada: o que foi pedido ao navegador e o que o
  // WebRTC autorizou de banda.
  const apresentacao = async (): Promise<{ bitrates: number[]; altura: number } | null> =>
    paginaA.evaluate(() => {
      const pcs = (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs;
      for (const pc of pcs) {
        for (const remetente of pc.getSenders()) {
          const track = remetente.track;
          if (track?.kind !== 'video') continue;
          const config = track.getSettings();
          // A track de tela pede altura muito maior que a da webcam.
          if ((config.height ?? 0) < 700) continue;
          return {
            bitrates: remetente.getParameters().encodings.map((e) => e.maxBitrate ?? 0),
            altura: config.height ?? 0,
          };
        }
      }
      return null;
    });

  await expect.poll(apresentacao, { timeout: 30_000 }).not.toBeNull();
  const medido = await apresentacao();

  // 2,5 Mbps é o preset 1080p15: bem acima do vídeo de câmera.
  expect(Math.max(...(medido?.bitrates ?? [0]))).toBeGreaterThanOrEqual(2_500_000);
  expect(medido?.altura ?? 0).toBeGreaterThanOrEqual(1080);

  await contextoA.close();
  await contextoB.close();
});

test('a mensagem de um chega ao outro', async ({ browser, request }) => {
  const { paginaA, paginaB, contextos } = await abrirSalaComDuasPessoas(browser, request);

  await paginaA.getByRole('button', { name: 'Abrir chat' }).click();
  await paginaB.getByRole('button', { name: 'Abrir chat' }).click();

  await paginaA.getByLabel('Mensagem').fill('mensagem de teste');
  await paginaA.getByRole('button', { name: 'Enviar' }).click();

  await expect(paginaB.getByText('mensagem de teste')).toBeVisible({ timeout: 20_000 });

  for (const c of contextos) await c.close();
});

test('a mensagem avisa quem está com o chat fechado', async ({ browser, request }) => {
  const { paginaA, paginaB, contextos } = await abrirSalaComDuasPessoas(browser, request);

  await paginaA.getByRole('button', { name: 'Abrir chat' }).click();
  await paginaA.getByLabel('Mensagem').fill('olha isso aqui');
  await paginaA.getByRole('button', { name: 'Enviar' }).click();

  // B está com o chat fechado: prévia flutuante e contador no botão.
  await expect(paginaB.getByText('olha isso aqui')).toBeVisible({ timeout: 20_000 });
  await expect(
    paginaB.getByRole('button', { name: /Abrir chat, 1 mensagem nova/ }),
  ).toBeVisible();

  // Abrir o chat zera o contador. O painel aberto se prova pelo campo de
  // mensagem — "Fechar chat" existe no X do painel e no botão da barra.
  await paginaB.getByRole('button', { name: /Abrir chat/ }).click();
  await expect(paginaB.getByLabel('Mensagem')).toBeVisible();
  await expect(paginaB.getByRole('button', { name: /mensagem nova/ })).toHaveCount(0);

  for (const c of contextos) await c.close();
});

test('os painéis laterais ocupam toda a área acima da barra', async ({ browser, request }) => {
  // Antes da correção o painel tinha a altura do conteúdo — 217px numa tela de
  // 720 — porque a aside não tinha regra de altura dentro de um contêiner bloco.
  const { paginaA, contextos } = await abrirSalaComDuasPessoas(browser, request);

  const alturaDaTela = paginaA.viewportSize()?.height ?? 0;
  const barra = await paginaA.getByRole('contentinfo').boundingBox();
  const disponivel = alturaDaTela - (barra?.height ?? 0);
  expect(disponivel).toBeGreaterThan(0);

  for (const painel of ['Abrir chat', 'Abrir pessoas'] as const) {
    await paginaA.getByRole('button', { name: new RegExp(painel) }).click();

    const caixa = await paginaA.getByRole('complementary').boundingBox();
    expect(caixa).not.toBeNull();
    // Tolerância para os 12px de respiro em cima e embaixo do contêiner.
    expect(caixa?.height ?? 0).toBeGreaterThan(disponivel - 30);
  }

  for (const c of contextos) await c.close();
});

test('fixar alguém promove a pessoa ao palco', async ({ browser, request }) => {
  const { paginaA, paginaB, contextos } = await abrirSalaComDuasPessoas(browser, request);
  await expect(paginaA.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  await paginaA.getByRole('button', { name: 'Abrir pessoas' }).click();
  await expect(paginaA.getByText('2 pessoas')).toBeVisible();

  await paginaA.getByRole('button', { name: /^Fixar / }).first().click();
  await expect(paginaA.getByTestId('palco')).toBeVisible({ timeout: 15_000 });
  await expect(paginaA.getByText(/está fixado na sua tela/)).toBeVisible();

  // Fixar é local: não muda a visão de quem está do outro lado.
  await expect(paginaB.getByTestId('palco')).toHaveCount(0);

  for (const c of contextos) await c.close();
});

test('fixar alguém não perde a apresentação, e dá para desafixar', async ({
  browser,
  request,
}) => {
  const { paginaA, paginaB, contextos } = await abrirSalaComDuasPessoas(browser, request);
  await expect(paginaB.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  // A apresenta; B vê o palco.
  await paginaA.getByRole('button', { name: 'Apresentar agora' }).click();
  await paginaA.getByRole('menuitem', { name: 'A tela inteira' }).click();
  await expect(paginaB.getByTestId('palco')).toBeVisible({ timeout: 30_000 });

  // B fixa a pessoa: o palco passa a ser ela, mas a apresentação continua
  // acessível na faixa em vez de sumir.
  await paginaB.getByRole('button', { name: /^Fixar (?!tela)/ }).first().click();
  await expect(paginaB.getByText(/está fixado na sua tela/)).toBeVisible({ timeout: 15_000 });
  await expect(paginaB.getByRole('button', { name: /^Fixar tela de/ })).toBeVisible();

  // E dá para voltar: o botão de desafixar vive no próprio palco.
  await paginaB.getByRole('button', { name: /^Desafixar/ }).click();
  await expect(paginaB.getByText(/está compartilhando a tela/)).toBeVisible({ timeout: 15_000 });

  for (const c of contextos) await c.close();
});

test('a tela compartilhada vira palco para o outro', async ({ browser, request }) => {
  const { paginaA, paginaB, contextos } = await abrirSalaComDuasPessoas(browser, request);

  // O menu pré-seleciona a superfície; o diálogo do navegador vem depois e,
  // no Playwright, é resolvido por --auto-select-desktop-capture-source.
  await paginaA.getByRole('button', { name: 'Apresentar agora' }).click();
  await paginaA.getByRole('menuitem', { name: 'A tela inteira' }).click();

  await expect(paginaB.getByTestId('palco')).toBeVisible({ timeout: 30_000 });
  await expect(paginaB.getByText(/está compartilhando a tela/)).toBeVisible();
  // Quem recebe vê o vídeo de verdade.
  expect(await paginaB.locator('[data-testid="palco"] video').count()).toBe(1);

  // Quem apresenta NÃO vê a própria tela de volta: isso seria o espelho
  // infinito. Vê o aviso e o botão de parar.
  await expect(paginaA.getByText('Você está apresentando')).toBeVisible();
  expect(await paginaA.locator('[data-testid="palco"] video').count()).toBe(0);

  await paginaA.getByRole('button', { name: 'Parar de apresentar' }).first().click();
  await expect(paginaB.getByTestId('palco')).toHaveCount(0, { timeout: 20_000 });

  for (const c of contextos) await c.close();
});

test('convidado sem conta entra só com o nome', async ({ browser, request }) => {
  // O anfitrião cria a sala.
  const contextoA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const paginaA = await contextoA.newPage();
  await entrarNaConta(paginaA, ANFITRIAO);
  await paginaA.getByLabel('Nome da reunião').fill('Convidado');
  await paginaA.getByRole('button', { name: 'Criar reunião' }).click();
  await paginaA.waitForURL(/\/sala\/[a-z]{3}-[a-z]{4}-[a-z]{3}/);
  const slug = paginaA.url().split('/sala/')[1] ?? '';
  await paginaA.getByRole('button', { name: 'Entrar na sala' }).click();

  // O convidado abre o link sem nunca ter feito login.
  const contextoB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const paginaB = await contextoB.newPage();
  await paginaB.goto(`/sala/${slug}`);

  await paginaB.getByLabel('Seu nome').fill('Visitante');
  await paginaB.getByRole('button', { name: 'Entrar' }).click();
  await paginaB.getByRole('button', { name: 'Entrar na sala' }).click();

  // Os dois se veem, e o anfitrião vê o nome digitado pelo convidado.
  await expect(paginaB.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });
  await expect(paginaA.getByText('Visitante')).toBeVisible({ timeout: 30_000 });

  await contextoA.close();
  await contextoB.close();
});

test('convidado recebe 404 em sala inexistente', async ({ browser }) => {
  const contexto = await browser.newContext();
  const pagina = await contexto.newPage();
  await pagina.goto('/sala/aaa-bbbb-ccc');

  await pagina.getByLabel('Seu nome').fill('Visitante');
  await pagina.getByRole('button', { name: 'Entrar' }).click();

  await expect(pagina.getByText('Sala não encontrada')).toBeVisible({ timeout: 15_000 });
  await contexto.close();
});

test('o admin observa em silêncio: vê os outros e não aparece para eles', async ({
  browser,
  request,
}) => {
  await request.post('/api/auth/register', { data: CONVIDADO, failOnStatusCode: false });

  // Dois participantes normais na sala.
  const contextoP1 = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const p1 = await contextoP1.newPage();
  await entrarNaConta(p1, ANFITRIAO);
  await p1.getByLabel('Nome da reunião').fill('Observada');
  await p1.getByRole('button', { name: 'Criar reunião' }).click();
  await p1.waitForURL(/\/sala\//);
  const slug = p1.url().split('/sala/')[1] ?? '';
  await p1.getByRole('button', { name: 'Entrar na sala' }).click();

  const contextoP2 = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const p2 = await contextoP2.newPage();
  await entrarNaConta(p2, CONVIDADO);
  await p2.goto(`/sala/${slug}`);
  await p2.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(p1.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  // Cada participante vê 2 tiles: o próprio e o do outro. Nem mais.
  await expect(p2.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  // O admin entra em modo observação — conta ADMIN é a anfitriã, mas por outra
  // sessão para não conflitar a identity.
  const contextoAdmin = await browser.newContext();
  const admin = await contextoAdmin.newPage();
  await entrarNaConta(admin, ANFITRIAO);
  await admin.goto(`/observar/${slug}`);

  // O observador vê os dois participantes...
  await expect(admin.getByText(/Modo invisível/)).toBeVisible();
  await expect(admin.getByTestId('tile-participante')).toHaveCount(2, { timeout: 30_000 });

  // ...e os participantes continuam vendo só dois tiles — o admin é invisível.
  await expect(p1.getByTestId('tile-participante')).toHaveCount(2);
  await expect(p2.getByTestId('tile-participante')).toHaveCount(2);

  // A contagem do painel não inclui o observador.
  await expect
    .poll(
      async () => {
        const r = await admin.request.get('/api/admin/salas-ativas');
        const salas = (await r.json()) as Array<{
          nome: string;
          participantes: number;
          observadores: number;
        }>;
        const sala = salas.find((s) => s.nome === slug);
        return sala ? `${sala.participantes}/${sala.observadores}` : '';
      },
      { timeout: 30_000 },
    )
    .toBe('2/1');

  await contextoAdmin.close();
  await contextoP1.close();
  await contextoP2.close();
});

test('a reunião aparece no painel e vira histórico', async ({ browser, request }) => {
  const { paginaA, paginaB, slug, contextos } = await abrirSalaComDuasPessoas(browser, request);
  await expect(paginaB.getByTestId('tile-participante')).toHaveCount(2, { timeout: 45_000 });

  // O painel exige ADMIN; a conta anfitriã é admin.
  await expect
    .poll(
      async () => {
        const r = await paginaA.request.get('/api/admin/salas-ativas');
        const salas = (await r.json()) as Array<{ nome: string; participantes: number }>;
        return salas.find((s) => s.nome === slug)?.participantes ?? 0;
      },
      { timeout: 30_000 },
    )
    .toBe(2);

  // Todo mundo sai: a reunião deve virar histórico fechado, com o pico gravado.
  for (const c of contextos) await c.close();

  const contextoAdmin = await browser.newContext();
  const paginaAdmin = await contextoAdmin.newPage();
  await entrarNaConta(paginaAdmin, ANFITRIAO);

  await expect
    .poll(
      async () => {
        const r = await paginaAdmin.request.get('/api/admin/historico');
        const h = (await r.json()) as Array<{ sala: string; picoParticipantes: number }>;
        return h.find((x) => x.sala === slug)?.picoParticipantes ?? 0;
      },
      { timeout: 60_000 },
    )
    .toBe(2);

  await contextoAdmin.close();
});
