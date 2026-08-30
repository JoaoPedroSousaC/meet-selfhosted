import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:5173',
    launchOptions: {
      // Câmera e microfone sintéticos: o Chromium gera um padrão animado e um
      // tom, então há mídia real trafegando sem hardware nenhum.
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
        // Sem isto o Chromium abre o diálogo de escolha de janela ao
        // compartilhar a tela e o teste trava esperando interação humana.
        '--auto-select-desktop-capture-source=Entire screen',
      ],
    },
  },
  // Sobe web e API; o docker (Postgres + LiveKit) precisa estar de pé antes.
  webServer: [
    {
      command: 'pnpm dev',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @meet/api dev',
      url: 'http://localhost:3100/health',
      cwd: '../..',
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
