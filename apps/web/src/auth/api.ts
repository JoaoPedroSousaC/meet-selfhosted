export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'USER';
};

async function extrairErro(res: Response): Promise<never> {
  const corpo = (await res.json().catch(() => null)) as { message?: string } | null;
  throw new Error(corpo?.message ?? `Falha na requisição (${res.status})`);
}

// credentials: 'include' e o que faz o navegador enviar e receber o cookie
// httpOnly de sessao. Sem isso o login "funciona" e nada fica logado.
export async function login(email: string, password: string): Promise<SessionUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) return extrairErro(res);
  return (await res.json()) as SessionUser;
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
}

/** Devolve null quando não há sessão — 401 aqui é resposta esperada, não erro. */
export async function me(): Promise<SessionUser | null> {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (res.status === 401) return null;
  if (!res.ok) return extrairErro(res);
  return (await res.json()) as SessionUser;
}
