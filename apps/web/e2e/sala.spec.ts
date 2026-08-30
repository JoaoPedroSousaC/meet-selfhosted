import { expect, test, type Page } from '@playwright/test';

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
  await expect(page.getByLabel('Nome da sala')).toBeVisible();
}

test('duas pessoas na mesma sala se veem', async ({ browser, request }) => {
  // Idempotente: 409 significa que a conta já existe de uma execução anterior.
  await request.post('/api/auth/register', { data: CONVIDADO, failOnStatusCode: false });

  const contextoA = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const contextoB = await browser.newContext({ permissions: ['camera', 'microphone'] });
  const paginaA = await contextoA.newPage();
  const paginaB = await contextoB.newPage();

  // O anfitrião cria a sala e entra.
  await entrarNaConta(paginaA, ANFITRIAO);
  await paginaA.getByLabel('Nome da sala').fill('E2E');
  await paginaA.getByRole('button', { name: 'Criar sala' }).click();
  await paginaA.waitForURL(/\/sala\/[a-z]{3}-[a-z]{4}-[a-z]{3}/);

  const slug = paginaA.url().split('/sala/')[1] ?? '';
  expect(slug).toMatch(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/);

  await paginaA.getByRole('button', { name: 'Entrar na sala' }).click();

  // O convidado entra na mesma sala pelo código.
  await entrarNaConta(paginaB, CONVIDADO);
  await paginaB.goto(`/sala/${slug}`);
  await paginaB.getByRole('button', { name: 'Entrar na sala' }).click();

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

  await contextoA.close();
  await contextoB.close();
});
