import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';

// Duas contas distintas, e não a mesma em duas janelas: a identity do token é
// o User.id, e o LiveKit exige identidade única por sala — entrar duas vezes
// com a mesma conta faz o servidor expulsar a primeira sessão.
const HOST = { email: 'admin@mail.com', password: 'senha#123' };
const GUEST = {
  email: 'e2e-convidado@mail.com',
  name: 'Convidado E2E',
  password: 'senha-de-teste-e2e',
};

async function signIn(page: Page, account: { email: string; password: string }): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Senha').fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByLabel('Nome da reunião')).toBeVisible();
}

type OpenRoom = {
  pageA: Page;
  pageB: Page;
  slug: string;
  contexts: BrowserContext[];
};

async function openRoomWithTwoPeople(
  browser: Browser,
  request: APIRequestContext,
): Promise<OpenRoom> {
  // Idempotente: 409 significa que a conta já existe de uma execução anterior.
  await request.post('/api/auth/register', { data: GUEST, failOnStatusCode: false });

  const contextA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const contextB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  await signIn(pageA, HOST);
  await pageA.getByLabel('Nome da reunião').fill('E2E');
  await pageA.getByRole('button', { name: 'Criar reunião' }).click();
  await pageA.waitForURL(/\/room\/[a-z]{3}-[a-z]{4}-[a-z]{3}/);

  const slug = pageA.url().split('/room/')[1] ?? '';
  await pageA.getByRole('button', { name: 'Entrar na sala' }).click();

  await signIn(pageB, GUEST);
  await pageB.goto(`/room/${slug}`);
  await pageB.getByRole('button', { name: 'Entrar na sala' }).click();

  return { pageA, pageB, slug, contexts: [contextA, contextB] };
}

test('duas pessoas na mesma sala se veem', async ({ browser, request }) => {
  const { pageA, pageB, slug, contexts } = await openRoomWithTwoPeople(browser, request);
  expect(slug).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);

  // Cada lado precisa ver dois tiles: o próprio e o do outro. Se o SFU não
  // estivesse roteando, cada um veria apenas um.
  await expect(pageA.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });
  await expect(pageB.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  // E o vídeo do outro precisa estar decodificando quadros, não só montado.
  await expect
    .poll(
      async () =>
        pageB
          .locator('[data-testid="participant-tile"] video')
          .last()
          .evaluate((v) => (v as HTMLVideoElement).videoWidth),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0);

  for (const c of contexts) await c.close();
});

test('cria uma sala, ela aparece na lista, e dá para remover', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, HOST);

  await page.getByLabel('Nome da reunião').fill('Sala Para Remover');
  await page.getByRole('button', { name: 'Criar reunião' }).click();
  await page.waitForURL(/\/room\//);
  const slug = page.url().split('/room/')[1] ?? '';
  await page.goto('/');

  const card = page.getByRole('listitem').filter({ hasText: 'Sala Para Remover' });
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: /^Remover/ }).click();
  await page.getByRole('button', { name: 'Confirmar remoção' }).click();

  await expect(page.getByRole('listitem').filter({ hasText: 'Sala Para Remover' })).toHaveCount(0, {
    timeout: 10_000,
  });

  const r = await page.request.post(`/api/rooms/${slug}/token`);
  expect(r.status()).toBe(404);

  await context.close();
});

test('sozinho na sala você vê a própria câmera', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const page = await context.newPage();

  await signIn(page, HOST);
  await page.getByLabel('Nome da reunião').fill('Sozinho');
  await page.getByRole('button', { name: 'Criar reunião' }).click();
  await page.waitForURL(/\/room\//);
  await page.getByRole('button', { name: 'Entrar na sala' }).click();

  // Um tile, com vídeo decodificando de verdade — e não só as iniciais.
  await expect(page.getByTestId('participant-tile')).toHaveCount(1, { timeout: 45_000 });
  await expect(page.getByText(/Você é a única pessoa aqui/)).toBeVisible();

  await expect
    .poll(
      async () =>
        page
          .locator('[data-testid="participant-tile"] video')
          .first()
          .evaluate((v) => (v as HTMLVideoElement).videoWidth),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0);

  // O vídeo não pode passar por cima da barra de controles: sem altura
  // definida, ele assume o tamanho intrínseco do stream e cobre os botões.
  const tile = await page.getByTestId('participant-tile').boundingBox();
  const barra = await page.getByRole('contentinfo').boundingBox();
  expect(tile).not.toBeNull();
  expect(barra).not.toBeNull();
  expect((tile?.y ?? 0) + (tile?.height ?? 0)).toBeLessThanOrEqual(barra?.y ?? 0);

  await expect(page.getByRole('button', { name: 'Desligar microfone' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Desligar câmera' })).toBeVisible();

  await context.close();
});

test('toca um som quando alguém entra e quando alguém sai', async ({ browser, request }) => {
  await request.post('/api/auth/register', { data: GUEST, failOnStatusCode: false });

  const contextA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  // Instrumentação só do teste: conta quantos osciladores a página criou.
  // Cada aviso são duas notas, então dois osciladores por evento — contando
  // a própria entrada, a de quem chega e a saída de quem vai embora.
  await contextA.addInitScript(() => {
    (window as unknown as { __notes: number }).__notes = 0;
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function countNote(this: AudioContext) {
      (window as unknown as { __notes: number }).__notes += 1;
      return original.call(this);
    };
  });

  const pageA = await contextA.newPage();
  await signIn(pageA, HOST);
  await pageA.getByLabel('Nome da reunião').fill('Sons');
  await pageA.getByRole('button', { name: 'Criar reunião' }).click();
  await pageA.waitForURL(/\/room\//);
  const slug = pageA.url().split('/room/')[1] ?? '';
  await pageA.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(pageA.getByTestId('participant-tile')).toHaveCount(1, { timeout: 45_000 });

  const noteCount = async (): Promise<number> =>
    pageA.evaluate(() => (window as unknown as { __notes: number }).__notes);

  // A própria entrada toca: é a confirmação de que você conectou.
  await expect.poll(noteCount, { timeout: 20_000 }).toBe(2);

  const contextB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const pageB = await contextB.newPage();
  await signIn(pageB, GUEST);
  await pageB.goto(`/room/${slug}`);
  await pageB.getByRole('button', { name: 'Entrar na sala' }).click();

  await expect.poll(noteCount, { timeout: 30_000 }).toBe(4);

  await contextB.close();
  await expect.poll(noteCount, { timeout: 30_000 }).toBe(6);

  await contextA.close();
});

test('publica o vídeo em várias qualidades e com bitrate alto', async ({ browser, request }) => {
  await request.post('/api/auth/register', { data: GUEST, failOnStatusCode: false });

  const contextA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  // Guarda toda RTCPeerConnection criada para poder ler os encodings reais
  // negociados — é o estado do WebRTC, não uma cópia da nossa configuração.
  await contextA.addInitScript(() => {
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

  const pageA = await contextA.newPage();
  await signIn(pageA, HOST);
  await pageA.getByLabel('Nome da reunião').fill('Bitrate');
  await pageA.getByRole('button', { name: 'Criar reunião' }).click();
  await pageA.waitForURL(/\/room\//);
  const slug = pageA.url().split('/room/')[1] ?? '';
  await pageA.getByRole('button', { name: 'Entrar na sala' }).click();

  const contextB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const pageB = await contextB.newPage();
  await signIn(pageB, GUEST);
  await pageB.goto(`/room/${slug}`);
  await pageB.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(pageB.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  const layers = async (): Promise<number[]> =>
    pageA.evaluate(() => {
      const pcs = (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs;
      for (const pc of pcs) {
        const video = pc.getSenders().find((s) => s.track?.kind === 'video');
        const encodings = video?.getParameters().encodings ?? [];
        if (encodings.length > 0) return encodings.map((e) => e.maxBitrate ?? 0);
      }
      return [];
    });

  await expect.poll(layers, { timeout: 30_000 }).not.toHaveLength(0);
  const found = await layers();

  // Pelo menos duas camadas: é o que permite ao SFU servir quem está com a
  // internet ruim sem derrubar a qualidade de quem está bem. Não fixamos o
  // número exato porque o SDK descarta camadas coladas na resolução da
  // câmera — aqui, com a câmera sintética do Chromium, saem duas.
  expect(found.length).toBeGreaterThanOrEqual(2);

  // Teto alto na camada de cima e piso baixo na de baixo: é a faixa dentro da
  // qual o controle de congestionamento tem espaço para trabalhar.
  expect(Math.max(...found)).toBeGreaterThanOrEqual(1_500_000);
  expect(Math.min(...found.filter((b) => b > 0))).toBeLessThan(500_000);

  await contextA.close();
  await contextB.close();
});

test('apresenta a tela em Full HD', async ({ browser, request }) => {
  await request.post('/api/auth/register', { data: GUEST, failOnStatusCode: false });

  const contextA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  await contextA.addInitScript(() => {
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

  const pageA = await contextA.newPage();
  await signIn(pageA, HOST);
  await pageA.getByLabel('Nome da reunião').fill('FullHD');
  await pageA.getByRole('button', { name: 'Criar reunião' }).click();
  await pageA.waitForURL(/\/room\//);
  const slug = pageA.url().split('/room/')[1] ?? '';
  await pageA.getByRole('button', { name: 'Entrar na sala' }).click();

  const contextB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const pageB = await contextB.newPage();
  await signIn(pageB, GUEST);
  await pageB.goto(`/room/${slug}`);
  await pageB.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(pageB.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  await pageA.getByRole('button', { name: 'Apresentar agora' }).click();
  await pageA.getByRole('menuitem', { name: 'A tela inteira' }).click();
  await expect(pageB.getByTestId('stage')).toBeVisible({ timeout: 30_000 });

  const apresentacao = async (): Promise<{ bitrates: number[]; altura: number } | null> =>
    pageA.evaluate(() => {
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

  expect(Math.max(...(medido?.bitrates ?? [0]))).toBeGreaterThanOrEqual(2_500_000);
  expect(medido?.altura ?? 0).toBeGreaterThanOrEqual(1080);

  await contextA.close();
  await contextB.close();
});

test('a mensagem de um chega ao outro', async ({ browser, request }) => {
  const { pageA, pageB, contexts } = await openRoomWithTwoPeople(browser, request);

  await pageA.getByRole('button', { name: 'Abrir chat' }).click();
  await pageB.getByRole('button', { name: 'Abrir chat' }).click();

  await pageA.getByLabel('Mensagem').fill('mensagem de teste');
  await pageA.getByRole('button', { name: 'Enviar' }).click();

  await expect(pageB.getByText('mensagem de teste')).toBeVisible({ timeout: 20_000 });

  for (const c of contexts) await c.close();
});

test('a mensagem avisa quem está com o chat fechado', async ({ browser, request }) => {
  const { pageA, pageB, contexts } = await openRoomWithTwoPeople(browser, request);

  await pageA.getByRole('button', { name: 'Abrir chat' }).click();
  await pageA.getByLabel('Mensagem').fill('olha isso aqui');
  await pageA.getByRole('button', { name: 'Enviar' }).click();

  await expect(pageB.getByText('olha isso aqui')).toBeVisible({ timeout: 20_000 });
  await expect(pageB.getByRole('button', { name: /Abrir chat, 1 mensagem nova/ })).toBeVisible();

  // Abrir o chat zera o contador. O painel aberto se prova pelo campo de
  // mensagem — "Fechar chat" existe no X do painel e no botão da barra.
  await pageB.getByRole('button', { name: /Abrir chat/ }).click();
  await expect(pageB.getByLabel('Mensagem')).toBeVisible();
  await expect(pageB.getByRole('button', { name: /mensagem nova/ })).toHaveCount(0);

  for (const c of contexts) await c.close();
});

test('os painéis laterais ocupam toda a área acima da barra', async ({ browser, request }) => {
  // Antes da correção o painel tinha a altura do conteúdo — 217px numa tela de
  // 720 — porque a aside não tinha regra de altura dentro de um contêiner bloco.
  const { pageA, contexts } = await openRoomWithTwoPeople(browser, request);

  const alturaDaTela = pageA.viewportSize()?.height ?? 0;
  const barra = await pageA.getByRole('contentinfo').boundingBox();
  const disponivel = alturaDaTela - (barra?.height ?? 0);
  expect(disponivel).toBeGreaterThan(0);

  for (const panel of ['Abrir chat', 'Abrir pessoas'] as const) {
    await pageA.getByRole('button', { name: new RegExp(panel) }).click();

    const caixa = await pageA.getByRole('complementary').boundingBox();
    expect(caixa).not.toBeNull();
    // Tolerância para os 12px de respiro em cima e embaixo do contêiner.
    expect(caixa?.height ?? 0).toBeGreaterThan(disponivel - 30);
  }

  for (const c of contexts) await c.close();
});

test('fixar alguém promove a pessoa ao palco', async ({ browser, request }) => {
  const { pageA, pageB, contexts } = await openRoomWithTwoPeople(browser, request);
  await expect(pageA.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  await pageA.getByRole('button', { name: 'Abrir pessoas' }).click();
  await expect(pageA.getByRole('heading', { name: 'Pessoas · 2' })).toBeVisible();

  await pageA
    .getByRole('button', { name: /^Fixar / })
    .first()
    .click();
  await expect(pageA.getByTestId('stage')).toBeVisible({ timeout: 15_000 });
  await expect(pageA.getByText(/está fixado na sua tela/)).toBeVisible();

  await expect(pageB.getByTestId('stage')).toHaveCount(0);

  for (const c of contexts) await c.close();
});

test('fixar alguém não perde a apresentação, e dá para desafixar', async ({ browser, request }) => {
  const { pageA, pageB, contexts } = await openRoomWithTwoPeople(browser, request);
  await expect(pageB.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  await pageA.getByRole('button', { name: 'Apresentar agora' }).click();
  await pageA.getByRole('menuitem', { name: 'A tela inteira' }).click();
  await expect(pageB.getByTestId('stage')).toBeVisible({ timeout: 30_000 });

  // B fixa a pessoa: o palco passa a ser ela, mas a apresentação continua
  // acessível na faixa em vez de sumir.
  await pageB
    .getByRole('button', { name: /^Fixar (?!tela)/ })
    .first()
    .click();
  await expect(pageB.getByText(/está fixado na sua tela/)).toBeVisible({ timeout: 15_000 });
  await expect(pageB.getByRole('button', { name: /^Fixar tela de/ })).toBeVisible();

  await pageB.getByRole('button', { name: /^Desafixar/ }).click();
  await expect(pageB.getByText(/está compartilhando a tela/)).toBeVisible({ timeout: 15_000 });

  for (const c of contexts) await c.close();
});

test('a tela compartilhada vira palco para o outro', async ({ browser, request }) => {
  const { pageA, pageB, contexts } = await openRoomWithTwoPeople(browser, request);

  // O menu pré-seleciona a superfície; o diálogo do navegador vem depois e,
  // no Playwright, é resolvido por --auto-select-desktop-capture-source.
  await pageA.getByRole('button', { name: 'Apresentar agora' }).click();
  await pageA.getByRole('menuitem', { name: 'A tela inteira' }).click();

  await expect(pageB.getByTestId('stage')).toBeVisible({ timeout: 30_000 });
  await expect(pageB.getByText(/está compartilhando a tela/)).toBeVisible();
  expect(await pageB.locator('[data-testid="stage"] video').count()).toBe(1);

  // Quem apresenta NÃO vê a própria tela de volta: isso seria o espelho
  // infinito. Vê o aviso e o botão de parar.
  await expect(pageA.getByText('Você está apresentando')).toBeVisible();
  expect(await pageA.locator('[data-testid="stage"] video').count()).toBe(0);

  await pageA.getByRole('button', { name: 'Parar de apresentar' }).first().click();
  await expect(pageB.getByTestId('stage')).toHaveCount(0, { timeout: 20_000 });

  for (const c of contexts) await c.close();
});

test('convidado sem conta entra só com o nome', async ({ browser, request }) => {
  const contextA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const pageA = await contextA.newPage();
  await signIn(pageA, HOST);
  await pageA.getByLabel('Nome da reunião').fill('Convidado');
  await pageA.getByRole('button', { name: 'Criar reunião' }).click();
  await pageA.waitForURL(/\/room\/[a-z]{3}-[a-z]{4}-[a-z]{3}/);
  const slug = pageA.url().split('/room/')[1] ?? '';
  await pageA.getByRole('button', { name: 'Entrar na sala' }).click();

  const contextB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const pageB = await contextB.newPage();
  await pageB.goto(`/room/${slug}`);

  await pageB.getByLabel('Seu nome').fill('Visitante');
  await pageB.getByRole('button', { name: 'Entrar' }).click();
  await pageB.getByRole('button', { name: 'Entrar na sala' }).click();

  await expect(pageB.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });
  await expect(pageA.getByText('Visitante')).toBeVisible({ timeout: 30_000 });

  await contextA.close();
  await contextB.close();
});

test('convidado recebe 404 em sala inexistente', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/room/aaa-bbbb-ccc');

  await page.getByLabel('Seu nome').fill('Visitante');
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page.getByText('Sala não encontrada')).toBeVisible({ timeout: 15_000 });
  await context.close();
});

test('o admin observa em silêncio: vê os outros e não aparece para eles', async ({
  browser,
  request,
}) => {
  await request.post('/api/auth/register', { data: GUEST, failOnStatusCode: false });

  const contextP1 = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const p1 = await contextP1.newPage();
  await signIn(p1, HOST);
  await p1.getByLabel('Nome da reunião').fill('Observada');
  await p1.getByRole('button', { name: 'Criar reunião' }).click();
  await p1.waitForURL(/\/room\//);
  const slug = p1.url().split('/room/')[1] ?? '';
  await p1.getByRole('button', { name: 'Entrar na sala' }).click();

  const contextP2 = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const p2 = await contextP2.newPage();
  await signIn(p2, GUEST);
  await p2.goto(`/room/${slug}`);
  await p2.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(p1.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  await expect(p2.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  // O admin entra em modo observação — conta ADMIN é a anfitriã, mas por outra
  // sessão para não conflitar a identity.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, HOST);
  await admin.goto(`/watch/${slug}`);

  await expect(admin.getByText(/Modo invisível/)).toBeVisible();
  await expect(admin.getByTestId('participant-tile')).toHaveCount(2, { timeout: 30_000 });

  await expect(p1.getByTestId('participant-tile')).toHaveCount(2);
  await expect(p2.getByTestId('participant-tile')).toHaveCount(2);

  // A contagem do painel não inclui o observador.
  await expect
    .poll(
      async () => {
        const r = await admin.request.get('/api/admin/active-rooms');
        const rooms = (await r.json()) as Array<{
          name: string;
          participants: number;
          observers: number;
        }>;
        const room = rooms.find((s) => s.name === slug);
        return room ? `${room.participants}/${room.observers}` : '';
      },
      { timeout: 30_000 },
    )
    .toBe('2/1');

  await adminContext.close();
  await contextP1.close();
  await contextP2.close();
});

test('a reunião aparece no painel e vira histórico', async ({ browser, request }) => {
  const { pageA, pageB, slug, contexts } = await openRoomWithTwoPeople(browser, request);
  await expect(pageB.getByTestId('participant-tile')).toHaveCount(2, { timeout: 45_000 });

  await expect
    .poll(
      async () => {
        const r = await pageA.request.get('/api/admin/active-rooms');
        const rooms = (await r.json()) as Array<{ name: string; participants: number }>;
        return rooms.find((s) => s.name === slug)?.participants ?? 0;
      },
      { timeout: 30_000 },
    )
    .toBe(2);

  for (const c of contexts) await c.close();

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await signIn(adminPage, HOST);

  await expect
    .poll(
      async () => {
        const r = await adminPage.request.get('/api/admin/history');
        const h = (await r.json()) as Array<{ room: string; peakParticipants: number }>;
        return h.find((x) => x.room === slug)?.peakParticipants ?? 0;
      },
      { timeout: 60_000 },
    )
    .toBe(2);

  await adminContext.close();
});
