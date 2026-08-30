import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';

afterEach(() => vi.unstubAllGlobals());

describe('LoginPage', () => {
  it('envia email e senha ao submeter', async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    render(<LoginPage onLogin={login} />);

    await userEvent.type(screen.getByLabelText('Email'), 'joao@empresa.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-secreta-123');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith('joao@empresa.com', 'senha-secreta-123');
    });
  });

  it('mostra a mensagem de erro quando o login falha', async () => {
    const login = vi.fn().mockRejectedValue(new Error('Credenciais inválidas'));
    render(<LoginPage onLogin={login} />);

    await userEvent.type(screen.getByLabelText('Email'), 'joao@empresa.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'errada');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Credenciais inválidas')).toBeInTheDocument();
  });

  it('desabilita o botão enquanto envia', async () => {
    const login = vi.fn().mockImplementation(() => new Promise(() => undefined));
    render(<LoginPage onLogin={login} />);

    await userEvent.type(screen.getByLabelText('Email'), 'joao@empresa.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-secreta-123');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrando…' })).toBeDisabled();
    });
  });
});
