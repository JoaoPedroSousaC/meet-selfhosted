import { validateEnv } from './env.schema';

const valid = {
  DATABASE_URL: 'postgresql://meet:meet@localhost:5432/meet?schema=public',
  LIVEKIT_URL: 'ws://localhost:7880',
  LIVEKIT_API_KEY: 'devkey',
  LIVEKIT_API_SECRET: 'devsecretdevsecretdevsecretdevsecret',
  JWT_SECRET: 'devjwtsecretdevjwtsecretdevjwtsecret',
  PORT: '3000',
};

describe('validateEnv', () => {
  it('aceita um ambiente completo e converte PORT para número', () => {
    const env = validateEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.LIVEKIT_API_KEY).toBe('devkey');
  });

  it('usa 3000 como PORT padrão quando ausente', () => {
    const { PORT: _omitted, ...withoutPort } = valid;
    expect(validateEnv(withoutPort).PORT).toBe(3000);
  });

  it('rejeita ambiente sem DATABASE_URL, citando o campo', () => {
    const { DATABASE_URL: _omitted, ...withoutDatabase } = valid;
    expect(() => validateEnv(withoutDatabase)).toThrow(/DATABASE_URL/);
  });

  it('guarda as amostras de telemetria por 5 dias quando nada é dito', () => {
    expect(validateEnv(valid).TELEMETRY_SAMPLE_RETENTION_DAYS).toBe(5);
  });

  it('aceita outra retenção e converte para número', () => {
    const env = validateEnv({ ...valid, TELEMETRY_SAMPLE_RETENTION_DAYS: '30' });
    expect(env.TELEMETRY_SAMPLE_RETENTION_DAYS).toBe(30);
  });

  it('rejeita retenção zero', () => {
    expect(() => validateEnv({ ...valid, TELEMETRY_SAMPLE_RETENTION_DAYS: '0' })).toThrow(
      /TELEMETRY_SAMPLE_RETENTION_DAYS/,
    );
  });

  it('rejeita LIVEKIT_API_SECRET com menos de 32 caracteres', () => {
    expect(() => validateEnv({ ...valid, LIVEKIT_API_SECRET: 'curto' })).toThrow(
      /LIVEKIT_API_SECRET/,
    );
  });
});
