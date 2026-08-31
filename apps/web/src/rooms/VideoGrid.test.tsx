import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from 'livekit-client';
import { VideoGrid } from './VideoGrid';

type Ref = {
  participant: {
    identity: string;
    name: string;
    isLocal?: boolean;
    isMicrophoneEnabled?: boolean;
  };
  source: string;
  // Placeholder (participante sem nada publicado) não tem publication.
  publication?: object;
};

const tracks: Ref[] = [];

vi.mock('./ConnectionIndicator', () => ({ ConnectionIndicator: () => null }));

const setScreenShareEnabled = vi.fn();
const localMock = {
  identity: 'eu',
  name: 'Eu',
  isMicrophoneEnabled: true,
  setScreenShareEnabled,
};

vi.mock('@livekit/components-react', () => ({
  useTracks: () => tracks,
  useIsSpeaking: () => false,
  useLocalParticipant: () => ({ localParticipant: localMock }),
  isTrackReference: (r: Ref) => r.publication !== undefined,
  VideoTrack: ({ trackRef }: { trackRef: Ref }) => (
    <video data-source={trackRef.source} data-identity={trackRef.participant.identity} />
  ),
}));

function camera(identity: string, name: string, extras: Partial<Ref['participant']> = {}): Ref {
  return {
    participant: { identity, name, isLocal: false, isMicrophoneEnabled: true, ...extras },
    source: Track.Source.Camera,
    publication: {},
  };
}
function ownCamera(name = 'Eu'): Ref {
  return camera('eu', name, { isLocal: true });
}
function ownScreenShare(): Ref {
  return {
    participant: { identity: 'eu', name: 'Eu', isLocal: true, isMicrophoneEnabled: true },
    source: Track.Source.ScreenShare,
    publication: {},
  };
}
function screenShare(identity: string, name: string): Ref {
  return {
    participant: { identity, name, isLocal: false, isMicrophoneEnabled: true },
    source: Track.Source.ScreenShare,
    publication: {},
  };
}
function placeholder(identity: string, name: string): Ref {
  return { participant: { identity, name, isLocal: false }, source: Track.Source.Camera };
}

beforeEach(() => {
  tracks.length = 0;
  setScreenShareEnabled.mockReset();
});

describe('VideoGrid', () => {
  it('mostra a sua própria câmera quando você está sozinho', () => {
    tracks.push(ownCamera());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const tiles = screen.getAllByTestId('participant-tile');
    expect(tiles).toHaveLength(1);
    expect(tiles[0]?.querySelector('video')).toHaveAttribute('data-identity', 'eu');
  });

  it('avisa que você está sozinho sem esconder o vídeo', () => {
    tracks.push(ownCamera());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);
    expect(screen.getByText(/Você é a única pessoa aqui/)).toBeInTheDocument();
  });

  it('mostra as iniciais quando você está sozinho e sem câmera', () => {
    // Sem track de câmera publicada não há vídeo para mostrar.
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);
    expect(screen.getByText('E')).toBeInTheDocument();
    expect(screen.queryByTestId('participant-tile')).not.toBeInTheDocument();
  });

  it('mostra os outros na grade e a própria câmera como miniatura', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), camera('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    // Dois na grade mais a miniatura própria.
    expect(screen.getAllByTestId('participant-tile')).toHaveLength(3);
    expect(screen.queryByTestId('stage')).not.toBeInTheDocument();
  });

  it('marca quem está com o microfone mudo', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana', { isMicrophoneEnabled: false }));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);
    expect(screen.getAllByTestId('participant-tile')[0]?.querySelector('svg')).toBeTruthy();
  });

  it('promove a tela compartilhada a palco', () => {
    tracks.push(
      ownCamera(),
      camera('u1', 'Ana'),
      screenShare('u2', 'Bruno'),
      camera('u2', 'Bruno'),
    );
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    expect(screen.getByText('Bruno está compartilhando a tela')).toBeInTheDocument();
  });

  it('fixar uma pessoa a promove a palco, acima da apresentação', async () => {
    // Fixar é um pedido explícito de quem assiste; ganha da apresentação.
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={vi.fn()} />);

    expect(screen.getByText('Ana está fixado na sua tela')).toBeInTheDocument();
  });

  it('fixar alguém não faz a apresentação sumir', async () => {
    // Ela desce para a faixa, de onde dá para fixá-la por sua vez.
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Fixar tela de Bruno' })).toBeInTheDocument();
  });

  it('dá para desafixar a partir do palco', async () => {
    const onPin = vi.fn();
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={onPin} />);

    await userEvent.click(screen.getByRole('button', { name: 'Desafixar Ana' }));
    expect(onPin).toHaveBeenCalledWith(null);
  });

  it('dá para fixar a apresentação', async () => {
    const onPin = vi.fn();
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={onPin} />);

    await userEvent.click(screen.getByRole('button', { name: 'Fixar tela de Bruno' }));
    expect(onPin).toHaveBeenCalledWith('u2|screen_share');
  });

  it('a apresentação fixada vai para o palco', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u2|screen_share" onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
  });

  it('não devolve a própria tela nem quando ela desce para a faixa', () => {
    // O espelho infinito vale igual em miniatura.
    tracks.push(ownCamera(), camera('u1', 'Ana'), ownScreenShare());
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={vi.fn()} />);

    expect(screen.getByText('Sua tela')).toBeInTheDocument();
    const videos = screen.getAllByTestId('participant-tile');
    expect(videos.some((t) => t.querySelector('video[data-source="screen_share"]'))).toBe(false);
  });

  it('no mosaico a apresentação não vira palco', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="grid" pinned={null} onPin={vi.fn()} />);

    expect(screen.queryByTestId('stage')).not.toBeInTheDocument();
  });

  it('no destaque os outros somem da tela', () => {
    tracks.push(
      ownCamera(),
      camera('u1', 'Ana'),
      camera('u2', 'Bruno'),
      screenShare('u3', 'Carla'),
    );
    render(<VideoGrid layout="spotlight" pinned={null} onPin={vi.fn()} />);

    expect(screen.getByTestId('stage')).toBeInTheDocument();
    // Só a miniatura própria sobra; Ana e Bruno saem de cena.
    expect(screen.getAllByTestId('participant-tile')).toHaveLength(1);
  });

  it('pede para fixar ao clicar no alfinete do tile', async () => {
    const onPin = vi.fn();
    tracks.push(ownCamera(), camera('u1', 'Ana'));
    render(<VideoGrid layout="auto" pinned={null} onPin={onPin} />);

    await userEvent.click(screen.getByRole('button', { name: 'Fixar Ana' }));
    expect(onPin).toHaveBeenCalledWith('u1|camera');
  });

  it('não devolve a sua própria tela para você', async () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), ownScreenShare());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toBeNull();
    expect(screen.getByText('Você está apresentando')).toBeInTheDocument();
  });

  it('oferece parar de apresentar no lugar da própria tela', async () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), ownScreenShare());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Parar de apresentar' }));
    expect(setScreenShareEnabled).toHaveBeenCalledWith(false);
  });

  it('mostra normalmente a tela de outra pessoa', () => {
    tracks.push(ownCamera(), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    expect(screen.queryByText('Você está apresentando')).not.toBeInTheDocument();
  });

  it('descarta placeholders de quem não publicou nada', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), placeholder('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);
    // Ana na grade + a miniatura própria; Bruno fica de fora.
    expect(screen.getAllByTestId('participant-tile')).toHaveLength(2);
  });
});
