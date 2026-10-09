# Meet

Aplicativo de videoconferência self-hosted para até 20 participantes, com painel administrativo para acompanhamento e auditoria.

## Tecnologias

- **Mídia:** LiveKit (SFU self-hosted)
- **Backend:** NestJS + Prisma + PostgreSQL
- **Frontend:** React + Vite + TypeScript + TailwindCSS
- **Infra:** Docker, pnpm workspaces + Turborepo

## Ambiente de Desenvolvimento

O ambiente roda totalmente via Docker, com hot-reload ativo. Node/pnpm no host são necessários apenas para testes E2E.

**1. Subir a stack:**
```bash
docker compose -f infra/docker-compose.yml up -d --build
# ou usando o atalho: pnpm docker:up
```

**2. Acessar a aplicação:**
Abra [http://localhost:5173](http://localhost:5173). 
*Conta padrão de admin:* `admin@mail.com` / `senha#123`

### Comandos Úteis

```bash
pnpm docker:logs    # Ver logs da API e Web
pnpm docker:down    # Parar serviços (mantém dados)
pnpm test           # Executar testes
pnpm typecheck      # Checar tipagem
```

> **Nota:** Modificações no `packages/shared` exigem rebuild (`pnpm docker:up`). Novas migrações devem rodar no container da API.

## Deploy em Produção

O ambiente de produção utiliza Nginx para gerenciar o domínio e TLS.

### 1. Preparação da Rede
- IP local fixo e DDNS configurado.
- Libere as portas no roteador apontando para o IP do servidor:
  - **80/TCP e 443/TCP** (Nginx)
  - **50000-50019/UDP** (Tráfego WebRTC do LiveKit - **obrigatório para vídeo/áudio**)
  - **7881/TCP** (LiveKit Fallback)

### 2. Certificados TLS
Crie a pasta `infra/certs/` e adicione seus certificados do DDNS/Domínio:
- `fullchain.pem` (Certificado + CA bundle concatenados)
- `privkey.pem` (Sua chave privada)

### 3. Configuração
```bash
cp infra/.env.prod.example infra/.env
```
Edite o arquivo `infra/.env` definindo o `DOMAIN` e preenchendo as senhas e secrets.

### 4. Execução
```bash
cd infra
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```
Acesse `https://seu-dominio`. O login só funciona via HTTPS.

## Conexões (painel do admin)

O item **Conexões** da barra lateral mostra, para quem está em reunião agora, a
saúde da conexão (boa, instável, caiu), latência, perda, banda e os aparelhos em
uso. Clicando numa pessoa abre a linha do tempo dela naquela reunião — quedas,
reconexões, trocas de microfone/câmera/saída de som — e os gráficos ao longo do
tempo. O mesmo detalhe é alcançado pelo **Histórico** do Painel, clicando no
nome de um participante.

Clicando no nome da sala (em Conexões ou no Histórico) abre a **reunião
inteira**: todos os participantes no mesmo eixo de tempo, com quedas e
instabilidade marcadas. Quando caem ao menos 2 pessoas e ao menos metade da sala
num intervalo de 60 segundos, a tela aponta uma **queda coletiva** — sinal de
problema no servidor ou na rede dele, não na internet de cada um — e o horário
para conferir no Grafana. A troca de rede (Wi-Fi ↔ celular, rede mais lenta)
também entra na linha do tempo, nos navegadores que informam isso (Chrome e Edge).

Os dados vêm do navegador de cada participante, que reporta a cada 10 segundos.
Quem está na sala mas parou de reportar há mais de 30 segundos aparece como
**Caiu** — a não ser que a tela tenha saído de vista antes (trocou de app ou
bloqueou o celular, escondeu a aba): aí aparece **Em segundo plano**, porque o
navegador congela a aba e o silêncio é esperado.

A API também registra a **rede pública** de onde cada pessoa envia, pelo IP, e
marca na linha do tempo quando ela muda no meio da reunião (de um Wi-Fi para
outro, do Wi-Fi para o 4G). O IP é guardado mascarado (`187.45.1.x`, ou o
prefixo /48 no IPv6), nunca inteiro. O nome da rede Wi-Fi não aparece: nenhum
navegador o expõe. Atrás do nginx, a API confia no `X-Forwarded-For` só de
proxies em rede privada.

Quem tenta entrar e não conecta ao servidor de vídeo — firewall, VPN, Wi-Fi que
bloqueia — vê uma tela explicando e um botão para tentar de novo, e a tentativa
aparece em **Conexões**, em "Não conseguiram entrar", por 24 horas: quem, em que
sala, o motivo e de qual rede.

Os eventos (quedas, trocas de aparelho) ficam guardados para sempre. As leituras
numéricas (as que alimentam os gráficos) são apagadas depois de
`TELEMETRY_SAMPLE_RETENTION_DAYS` dias — o padrão é 5.

## Monitoramento (Opcional)

É possível subir uma stack extra com Prometheus e Grafana. Defina a `GRAFANA_ADMIN_PASSWORD` no seu `infra/.env` e execute:

```bash
docker compose -f infra/docker-compose.prod.yml \
               -f infra/docker-compose.local.yml \
               -f infra/docker-compose.obs.yml up -d
```

Acesse o Grafana localmente via `http://localhost:3000`.

---
*Para troubleshoot avançado (problemas de TURN corporativo, conexões em loopback de casa, ou renovação de certificado), consulte o histórico deste repositório ou verifique logs via `docker compose logs`.*
