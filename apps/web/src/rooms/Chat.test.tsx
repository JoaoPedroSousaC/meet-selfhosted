import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Chat } from './Chat';

const send = vi.fn().mockResolvedValue(undefined);
const estado = {
  mensagens: [] as Array<{
    id: string;
    timestamp: number;
    message: string;
    from?: { identity: string; name?: string };
  }>,
  enviando: false,
};

beforeEach(() => {
  send.mockReset().mockResolvedValue(undefined);
  estado.mensagens = [];
  estado.enviando = false;
});

describe('Chat', () => {
  it('não renderiza nada quando fechado', () => {
    render(<Chat aberto={false} mensagens={estado.mensagens} enviando={false} onEnviar={send} onFechar={vi.fn()} />);
    expect(screen.queryByLabelText('Mensagem')).not.toBeInTheDocument();
  });

  it('envia a mensagem digitada e limpa o campo', async () => {
    render(<Chat aberto mensagens={estado.mensagens} enviando={estado.enviando} onEnviar={send} onFechar={vi.fn()} />);
    const campo = screen.getByLabelText('Mensagem');

    await userEvent.type(campo, 'bom dia');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(send).toHaveBeenCalledWith('bom dia');
    expect(campo).toHaveValue('');
  });

  it('não envia mensagem em branco', async () => {
    render(<Chat aberto mensagens={estado.mensagens} enviando={estado.enviando} onEnviar={send} onFechar={vi.fn()} />);
    await userEvent.type(screen.getByLabelText('Mensagem'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(send).not.toHaveBeenCalled();
  });

  it('mostra as mensagens recebidas com o autor', () => {
    estado.mensagens = [
      { id: 'm1', timestamp: 1, message: 'oi', from: { identity: 'u1', name: 'Ana' } },
      { id: 'm2', timestamp: 2, message: 'tudo bem?', from: { identity: 'u2', name: 'Bruno' } },
    ];
    render(<Chat aberto mensagens={estado.mensagens} enviando={estado.enviando} onEnviar={send} onFechar={vi.fn()} />);

    expect(screen.getByText('oi')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeInTheDocument();
  });

  it('cai para a identity quando a mensagem não traz nome', () => {
    estado.mensagens = [{ id: 'm1', timestamp: 1, message: 'oi', from: { identity: 'u1' } }];
    render(<Chat aberto mensagens={estado.mensagens} enviando={estado.enviando} onEnviar={send} onFechar={vi.fn()} />);
    expect(screen.getByText('u1')).toBeInTheDocument();
  });

  it('fecha ao clicar em fechar', async () => {
    const onFechar = vi.fn();
    render(<Chat aberto mensagens={estado.mensagens} enviando={false} onEnviar={send} onFechar={onFechar} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fechar chat' }));
    expect(onFechar).toHaveBeenCalled();
  });
});
