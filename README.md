# Meet

Aplicativo de videoconferência self-hosted, para salas de até 20 participantes,
com painel administrativo somente leitura para acompanhar salas ativas e
auditar histórico de participação.

## Stack

| Camada | Tecnologia |
|---|---|
| Mídia | LiveKit (SFU self-hosted, Apache 2.0) |
| Backend | NestJS + Prisma + PostgreSQL |
| Frontend | React + Vite + TypeScript + TailwindCSS |
| Monorepo | pnpm workspaces + Turborepo |

## Pré-requisitos

Apenas **Docker** rodando. Node e pnpm no host só são necessários para os testes
E2E (Playwright) — tudo o mais roda em container.

## Como iniciar

```bash
docker compose -f infra/docker-compose.yml up -d --build
docker compose -f infra/docker-compose.yml ps    # os 4 serviços devem estar Up
```

O primeiro build demora alguns minutos (instala o monorepo em duas imagens); os
seguintes reaproveitam o cache enquanto os manifestos não mudarem.

Abrir <http://localhost:5173>. A tela deve mostrar **Tudo no ar**, com Database
e Livekit em verde. Se algo estiver vermelho, é essa dependência que não subiu —
`docker compose -f infra/docker-compose.yml logs api` mostra o porquê.

Não há `.env` para copiar nem seed para rodar à mão: os segredos de dev estão no
compose e a API aplica as migrações e cria a conta admin ao subir.

### O que roda onde, e por quê

Os quatro serviços sobem juntos, **com hot reload preservado**: `apps/api/src` e
`apps/web/src` entram nos containers por bind mount, então o watch do NestJS e o
HMR do Vite reagem à edição no host como se rodassem nele.

O mount é de subdiretórios, nunca da raiz do repo — as `node_modules` ficam
dentro da imagem e não são cobertas por nada. É o que evita o conflito entre os
binários nativos do host (glibc) e os do container (musl: `@node-rs/argon2`,
engines do Prisma, esbuild), sem precisar de volumes de máscara.

Duas consequências que valem lembrar:

- **Alterar `packages/shared` exige rebuild** — ele é compilado dentro da imagem
  e o watch não o cobre: `docker compose -f infra/docker-compose.yml up -d --build api web`.
- **Migrações novas rodam no container**:
  `docker compose -f infra/docker-compose.yml exec api pnpm exec prisma migrate dev --name minha_migracao`.

Para produção existe uma stack separada — nginx servindo o web como estático,
sem Vite. Veja [Deploy em produção](#deploy-em-produção-docker--nginx).

## Portas

| Serviço | Porta | Observação |
|---|---|---|
| Web (Vite) | 5173 | proxy de `/api` para a API |
| API (NestJS) | 3100 | 3000 já é do EvoGest nesta máquina |
| PostgreSQL | 5433 | 5432 já é do EvoGest nesta máquina |
| LiveKit — sinalização | 7880 | HTTP/WebSocket |
| LiveKit — mídia | 7882/udp | tráfego WebRTC, não passa por proxy |

## Comandos

Atalhos do compose (equivalem ao `docker compose -f infra/docker-compose.yml …`):

```bash
pnpm docker:up      # sobe os 4 serviços, reconstruindo o que mudou
pnpm docker:logs    # segue os logs da api e do web
pnpm docker:down    # para tudo
```

Testes e typecheck rodam **dentro dos containers**, onde as dependências estão:

```bash
D="docker compose -f infra/docker-compose.yml exec"
$D api pnpm exec jest                       # 90 testes da API
$D web pnpm exec vitest run                 # 134 testes do web e do shared
$D api pnpm exec tsc -p tsconfig.json --noEmit   # TypeScript strict — o Vitest não checa tipos
$D web pnpm exec tsc --noEmit
```

Com `pnpm install` no host, `pnpm test`, `pnpm typecheck`, `pnpm build` e
`pnpm format` continuam funcionando como antes.

## Parar tudo

```bash
docker compose -f infra/docker-compose.yml down     # mantém os dados
docker compose -f infra/docker-compose.yml down -v  # apaga o volume do Postgres
```

## Estado atual

**Fatia 1 — Esqueleto e infra: concluída.** PostgreSQL e LiveKit em Docker,
API NestJS com ambiente validado na subida e `/health` que verifica de verdade
as duas dependências.

**Fatia 5 — Painel de controle: concluída.** Webhooks do LiveKit com assinatura
validada, log append-only auditável, projeções em sessões e participações, e
painel somente leitura em `/dashboard` para contas `ADMIN`.

**Entrada de convidado.** Quem tem o link entra sem conta, informando apenas o
nome. O painel marca esses participantes como convidados: o nome é
auto-declarado, não autenticado.

**Fatia 4 — Sala completa: concluída.** Controles de microfone, câmera, tela e
sair; tela compartilhada com palco dedicado; chat; mão levantada e reações.

**Fatia 3 — Entrar na sala: concluída.** Criação de sala, emissão do token de
acesso ao SFU, pré-sala com escolha de câmera e microfone, e a chamada de vídeo
funcionando. Provado por E2E com dois navegadores.

**Fatia 2 — Autenticação: concluída.** Modelos `User` e `Room`, cadastro, login
e logout, senhas com Argon2id, sessão em cookie `httpOnly` e guards de
autenticação e papel. Tela de login no web.

**Próxima — Fatia 6: endurecimento.** Compose de produção e documentação de
deploy estão feitos: nginx na frente terminando o TLS, com o domínio inteiro
governado por uma variável (`DOMAIN`) e o certificado montado por volume. Faltam
TURN e o teste de carga a 20 participantes.

### Conta padrão

A API roda o seed a cada subida e cria uma conta `ADMIN` de desenvolvimento:
**admin@mail.com / senha#123**.

É idempotente e **recusa rodar com `NODE_ENV=production`** — a senha é pública e
conhecida, e tem 9 caracteres, abaixo do mínimo de 12 exigido no cadastro. Em
produção a conta nasce de `ADMIN_EMAIL`/`ADMIN_PASSWORD`.

### Testar a chamada de vídeo

Os E2E rodam **no host** (o Playwright precisa dos navegadores instalados), mas
reaproveitam os containers já no ar — o `reuseExistingServer` do
`apps/web/playwright.config.ts` encontra o web em 5173 e a API em 3100 e não sobe
servidor nenhum:

```bash
pnpm install                        # só uma vez, para o Playwright
pnpm --filter @meet/web test:e2e    # 7 testes, incluindo convidado e painel
```

Manualmente, precisa de **duas contas diferentes**: a `identity` do token é o id
do usuário e o LiveKit exige identidade única por sala, então a mesma conta em
duas janelas faz a segunda expulsar a primeira.

### Criar outra conta

```bash
curl -X POST http://localhost:3100/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@empresa.com","name":"Seu Nome","password":"uma-senha-de-12-ou-mais"}'
```

Para promover a conta a `ADMIN` (o painel da Fatia 5 vai exigir):

```bash
docker compose -f infra/docker-compose.yml exec postgres psql -U meet -d meet \
  -c "UPDATE \"User\" SET role='ADMIN' WHERE email='voce@empresa.com';"
```

## Deploy em produção (Docker + nginx)

Tudo roda em containers: nginx (termina o TLS, serve o web e faz proxy), a API,
o PostgreSQL e o LiveKit. **O domínio é assunto exclusivo do nginx** — você
define `DOMAIN` no `infra/.env` e mais nada precisa saber o nome.

Este roteiro assume o cenário de **rede doméstica com DDNS**: um nome do No-IP
apontando para o IP da sua casa, e o certificado emitido pelo próprio No-IP.

### 1. O que precisa estar pronto na rede

- Docker e Docker Compose na máquina que vai servir.
- **IP local fixo** para essa máquina (reserva de DHCP no roteador). Se ele
  mudar, o encaminhamento de portas passa a apontar para o vazio.
- **Cliente de DDNS atualizando** o host do No-IP — o embutido do roteador ou o
  `noip-duc` rodando na máquina.
- **Encaminhamento de portas** no roteador, todas para o IP local da máquina:

| Porta | Protocolo | Quem atende | Por quê |
|---|---|---|---|
| 80 | TCP | nginx | redirect para HTTPS |
| 443 | TCP | nginx | a aplicação inteira |
| 50000-50019 | UDP | LiveKit | **mídia WebRTC — não passa pelo nginx** |
| 7881 | TCP | LiveKit | fallback ICE/TCP em redes que bloqueiam UDP |

A faixa UDP é a que costuma ser esquecida. Sem ela a sala abre, o chat funciona
e ninguém se vê nem se ouve: a sinalização vai pelo proxy, o vídeo não.

Para saber se as portas realmente chegam — **de fora da sua rede**, pelo 4G do
celular, nunca de dentro:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' http://seu-host.ddns.net
```

Se não responder, é provável que o provedor bloqueie a 80 e a 443 no link
residencial. Nesse caso publique noutras portas com `HTTP_PORT`/`HTTPS_PORT` no
`.env` e acesse com a porta na URL (`https://seu-host.ddns.net:8443`) — lembrando
de preencher também o `LIVEKIT_PUBLIC_URL` com essa porta.

### 2. Instalar o certificado do No-IP

O nginx espera dois arquivos em `infra/certs/`:

- `fullchain.pem` — o certificado do seu host **seguido da cadeia intermediária**
- `privkey.pem` — a chave privada gerada quando você emitiu o CSR

O No-IP entrega o certificado e o bundle da CA separados, então junte-os:

```bash
mkdir -p infra/certs
cat seu-host.crt intermediarios.ca-bundle > infra/certs/fullchain.pem
cp sua-chave.key infra/certs/privkey.pem
chmod 600 infra/certs/privkey.pem
```

**A ordem importa e o bundle não é opcional.** Só com o `.crt`, o navegador de
desktop costuma perdoar (ele tem a intermediária em cache de outra visita), mas
Android e clientes que não buscam a cadeia sozinhos recusam a conexão — o
sintoma é "funciona no meu PC e falha no celular".

Confira antes de subir:

```bash
openssl x509 -in infra/certs/fullchain.pem -noout -subject -dates   # nome e validade
# a chave tem de casar com o certificado: os dois md5 precisam ser idênticos
openssl x509 -in infra/certs/fullchain.pem -noout -modulus | openssl md5
openssl rsa  -in infra/certs/privkey.pem   -noout -modulus | openssl md5
```

`infra/certs/` está no `.gitignore` — a chave privada nunca entra no repositório.

### 3. Configurar os segredos

```bash
cp infra/.env.prod.example infra/.env
# edite infra/.env — nunca comite este arquivo
```

Preencha o `DOMAIN` (o host do DDNS, sem `https://` e sem barra) e gere os
segredos com `openssl rand -hex 32`: `POSTGRES_PASSWORD`, `LIVEKIT_API_KEY`,
`LIVEKIT_API_SECRET`, `JWT_SECRET`, mais o primeiro admin (`ADMIN_EMAIL` /
`ADMIN_PASSWORD`).

O `LIVEKIT_PUBLIC_URL` **não precisa ser preenchido**: ele sai do `DOMAIN`
automaticamente, como `wss://$DOMAIN`.

### 4. Subir

```bash
cd infra
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

No primeiro boot a API aplica as migrações e cria o admin a partir do `.env`
(idempotente).

### 5. Verificar

```bash
curl -sS https://seu-host.ddns.net/api/health   # {"status":"ok","database":"up","livekit":"up"}
curl -sSI http://seu-host.ddns.net | head -1    # HTTP/1.1 301 (redirect para HTTPS)
curl -sSI https://SEU-IP-PUBLICO --insecure     # deve falhar: só o domínio é atendido
```

Abra `https://seu-host.ddns.net` e entre com o admin do `.env`. **Troque a senha
depois.** Não existe acesso por HTTP: o cookie de sessão é `secure` em produção
e o navegador não o enviaria numa origem sem TLS, então o login só funciona pelo
domínio em HTTPS.

### Onde o domínio vive

Num lugar só: `DOMAIN`, no `infra/.env`. A partir dele,

- o nginx monta o `server_name` dos blocos de HTTP e HTTPS, interpolando
  `${DOMAIN}` em [default.conf.template](infra/nginx/default.conf.template) pelo
  `envsubst` do entrypoint oficial da imagem;
- o compose deriva o `LIVEKIT_PUBLIC_URL` que o navegador usa para o SFU.

Quem chega **pelo IP cru ou por qualquer outro nome não é atendido**: a 80
responde `444` (fecha a conexão sem resposta) e a 443 recusa o handshake antes
de apresentar o certificado. Num IP residencial, que bots varrem o dia inteiro,
isso corta o ruído pela raiz.

Trocar de domínio é editar o `DOMAIN`, pôr o novo certificado em `infra/certs/`
e recriar o nginx — nenhum arquivo do repositório muda.

### Renovar o certificado

O certificado do No-IP vence em data marcada. Renovar é trocar os dois arquivos
e reiniciar o container, sem rebuild:

```bash
cat novo.crt novo.ca-bundle > infra/certs/fullchain.pem
cp nova.key infra/certs/privkey.pem
docker compose -f docker-compose.prod.yml --env-file .env restart nginx
```

Não há HSTS na configuração, e isso é deliberado: com HSTS ativo, um certificado
vencido derruba o site sem recurso — o navegador deixa de oferecer a opção de
prosseguir mesmo assim.

### Duas armadilhas de rede doméstica

**O domínio não resolve de dentro de casa (hairpin NAT).** Muitos roteadores não
sabem devolver para dentro da rede uma conexão dirigida ao próprio IP público.
De fora funciona, de dentro dá timeout. A saída é um override de DNS local — no
roteador ou num Pi-hole — apontando `seu-host.ddns.net` para o IP **local** da
máquina.

**O IP público mudou e a mídia parou.** O DDNS se atualiza em minutos, mas o
LiveKit descobriu o IP público via STUN quando subiu e continua anunciando o
antigo aos navegadores: a sala conecta e o vídeo não passa. Reinicie o SFU:

```bash
docker compose -f docker-compose.prod.yml --env-file .env restart livekit
```

### Comandos úteis

```bash
docker compose -f docker-compose.prod.yml --env-file .env logs -f api
docker compose -f docker-compose.prod.yml --env-file .env exec nginx nginx -t   # valida a config
docker compose -f docker-compose.prod.yml --env-file .env down        # para tudo (mantém os dados)
docker compose -f docker-compose.prod.yml --env-file .env down -v     # apaga o volume do Postgres
docker compose -f docker-compose.prod.yml --env-file .env exec postgres \
  pg_dump -U meet meet > backup.sql                                   # backup do banco
```

### Redes muito restritivas (TURN)

A maioria conecta direto pela faixa UDP. Em redes corporativas que bloqueiam UDP,
é preciso um TURN sobre TLS na 443 — o LiveKit tem um embutido (`turn` no config)
ou use coturn. Note que a 443 já é do nginx: um TURN nessa porta exige outro
endereço ou o `turn` do LiveKit atrás do mesmo nginx. Só configure se ver usuários
travando na conexão; não é obrigatório para o funcionamento padrão.

## Painel de acompanhamento (opcional)

Prometheus, node_exporter e Grafana num overlay separado. Não sobe junto com a
stack normal: você escolhe carregá-lo passando mais um `-f`.

```bash
# na VPS
docker compose -f infra/docker-compose.prod.yml \
               -f infra/docker-compose.obs.yml --env-file infra/.env up -d

# nesta máquina, com o override local — NESTA ORDEM (ver nota sobre ports abaixo)
docker compose -f infra/docker-compose.prod.yml \
               -f infra/docker-compose.local.yml \
               -f infra/docker-compose.obs.yml up -d
```

Antes da primeira subida, defina `GRAFANA_ADMIN_PASSWORD` no `infra/.env` — o
compose recusa subir sem ela em vez de criar um painel com senha padrão.

### Como chegar nele

Os três serviços escutam em **127.0.0.1**, loopback da máquina que roda a stack.
Nada é publicado para a rede, nenhuma porta nova precisa ser aberta no roteador
e o nginx não é tocado: o `return 444` para quem chega fora do domínio continua
valendo igual.

Na sua máquina, isso é só abrir o navegador:

```
http://localhost:3000
```

Na VPS, o loopback é o de lá, então vai por túnel:

```bash
ssh -L 3000:localhost:3000 usuario@vps
# e então abra http://localhost:3000 no navegador daqui
```

O mesmo vale para a interface do Prometheus, em `9090`, útil para PromQL
avulso.

### O que o painel mostra

| Linha | Responde |
| --- | --- |
| A placa de rede | Quantos Mbps estão saindo e quanto sobra do link. **É o gargalo real** — o LiveKit não expõe contadores de bytes, só de pacotes, então a verdade sobre banda está na NIC. Ajuste a velocidade do link na variável do topo para a linha de teto significar algo. |
| Sintomas de saturação | Qualidade média das conexões, descarte de pacotes e latência de repasse. Quando o link satura, a chamada não cai — ela piora em silêncio. É aqui que isso aparece. |
| Carga do SFU | Salas ativas e participantes conectados. |
| A máquina | CPU, memória e disco. |

Os painéis de qualidade e latência ficam sem dados enquanto não há ninguém em
chamada: são médias sobre histogramas, e sem amostra não há divisão.

### Duas coisas que custam caro se esquecer

**Ligar as métricas do LiveKit derruba as chamadas em curso.** A opção
`prometheus.port` (em `infra/livekit.prod.yaml`) só é lida na subida do
processo, então a primeira vez exige recriar o container. Faça numa janela sem
reunião.

**A ordem dos `-f` importa.** `docker-compose.obs.yml` publica a porta de
métricas do LiveKit, e `ports` **concatena** entre arquivos — mas
`docker-compose.local.yml` usa `ports: !override`, que substitui a lista
inteira. Se o local vier depois do obs, ele apaga essa publicação e o Prometheus
fica sem o alvo do LiveKit. Obs por último.

### Por que host network

Os três containers usam `network_mode: host`, o que não é o padrão deste
repositório e merece explicação. `/proc/net` é relativo ao **namespace de
rede**, não ao sistema de arquivos: montar o `/proc` do host num container da
rede bridge entrega os contadores do `eth0` *do container*, não os da placa da
máquina. O número parece plausível e está errado. Como o host netns ignora
mapeamentos de `ports`, cada serviço recebe um endereço de escuta explícito
(`--web.listen-address`, `GF_SERVER_HTTP_ADDR`) — sem eles, subiriam em
`0.0.0.0` e exporiam as métricas para a rede local.

Consequência: as portas 3000, 9090 e 9100 do host precisam estar livres.

### Custo

Prometheus e Grafana somam cerca de 250 MB de RAM. O banco de métricas guarda 15
dias com teto rígido de 2 GB (`--storage.tsdb.retention.size`), então não tem
como encher o disco. O `node_exporter` monta `/` como somente-leitura.
