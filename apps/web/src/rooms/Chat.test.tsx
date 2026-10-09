import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Chat } from './Chat';

const send = vi.fn().mockResolvedValue(undefined);
const state = {
  messages: [] as Array<{
    id: string;
    timestamp: number;
    message: string;
    from?: { identity: string; name?: string };
  }>,
  sending: false,
};

beforeEach(() => {
  send.mockReset().mockResolvedValue(undefined);
  state.messages = [];
  state.sending = false;
});

describe('Chat', () => {
  it('não renderiza nada quando fechado', () => {
    render(
      <Chat
        open={false}
        messages={state.messages}
        sending={false}
        onSend={send}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByLabelText('Mensagem')).not.toBeInTheDocument();
  });

  it('envia a mensagem digitada e limpa o campo', async () => {
    render(
      <Chat
        open
        messages={state.messages}
        sending={state.sending}
        onSend={send}
        onClose={vi.fn()}
      />,
    );
    const field = screen.getByLabelText('Mensagem');

    await userEvent.type(field, 'bom dia');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(send).toHaveBeenCalledWith('bom dia');
    expect(field).toHaveValue('');
  });

  it('não envia mensagem em branco', async () => {
    render(
      <Chat
        open
        messages={state.messages}
        sending={state.sending}
        onSend={send}
        onClose={vi.fn()}
      />,
    );
    await userEvent.type(screen.getByLabelText('Mensagem'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(send).not.toHaveBeenCalled();
  });

  it('mostra as mensagens recebidas com o autor', () => {
    state.messages = [
      { id: 'm1', timestamp: 1, message: 'oi', from: { identity: 'u1', name: 'Ana' } },
      { id: 'm2', timestamp: 2, message: 'tudo bem?', from: { identity: 'u2', name: 'Bruno' } },
    ];
    render(
      <Chat
        open
        messages={state.messages}
        sending={state.sending}
        onSend={send}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('oi')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeInTheDocument();
  });

  it('o aviso de que as mensagens somem continua visível com a conversa andando', () => {
    state.messages = [
      { id: 'm1', timestamp: 1, message: 'oi', from: { identity: 'u1', name: 'Ana' } },
    ];
    render(
      <Chat
        open
        messages={state.messages}
        sending={state.sending}
        onSend={send}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText(/somem quando ela termina/)).toBeInTheDocument();
  });

  it('cai para a identity quando a mensagem não traz nome', () => {
    state.messages = [{ id: 'm1', timestamp: 1, message: 'oi', from: { identity: 'u1' } }];
    render(
      <Chat
        open
        messages={state.messages}
        sending={state.sending}
        onSend={send}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText('u1')).toBeInTheDocument();
  });

  it('fecha ao clicar em fechar', async () => {
    const onClose = vi.fn();
    render(<Chat open messages={state.messages} sending={false} onSend={send} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fechar chat' }));
    expect(onClose).toHaveBeenCalled();
  });
});
