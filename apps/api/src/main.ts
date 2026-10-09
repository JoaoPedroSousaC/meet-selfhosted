import 'reflect-metadata';
import cookieParser from 'cookie-parser';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureProxy } from './proxy';
import type { Env } from './config/env.schema';

async function bootstrap(): Promise<void> {
  // rawBody: a assinatura do webhook cobre os bytes exatos do corpo.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // O LiveKit envia os webhooks como application/webhook+json. Sem declarar
  // esse tipo aqui, o parser não o processa, rawBody fica vazio e toda
  // verificação de assinatura falha com 401.
  app.useBodyParser('json', { type: ['application/json', 'application/webhook+json'] });

  configureProxy(app);
  app.use(cookieParser());
  const config = app.get(ConfigService<Env, true>);
  await app.listen(config.get('PORT', { infer: true }));
}

void bootstrap();
