import { hash, verify } from '@node-rs/argon2';

// Parâmetros recomendados pela OWASP para Argon2id.
const OPCOES = {
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, OPCOES);
}

/** Devolve false para hash malformado em vez de lançar — quem chama trata
 *  senha errada e hash corrompido do mesmo jeito: acesso negado. */
export async function verifyPassword(hashArmazenado: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashArmazenado, plain);
  } catch {
    return false;
  }
}
