import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // Em container a API é outro serviço do compose (http://api:3100); no
        // host, é a porta local. Por isso o alvo vem do ambiente.
        target: process.env['API_PROXY_TARGET'] ?? 'http://localhost:3100',
        changeOrigin: true,
        // X-Forwarded-For: sem ele a API vê o IP do Vite em vez do de quem usa,
        // e a troca de rede na telemetria nunca aparece em desenvolvimento.
        xfwd: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // Sem isto o Vitest tentaria rodar os testes do Playwright em e2e/.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
