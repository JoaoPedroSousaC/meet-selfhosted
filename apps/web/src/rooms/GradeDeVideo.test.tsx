import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from 'livekit-client';
import { GradeDeVideo } from './GradeDeVideo';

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

vi.mock('./IndicadorDeConexao', () => ({ IndicadorDeConexao: () => null }));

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
function propria(name = 'Eu'): Ref {
  return camera('eu', name, { isLocal: true });
}
function telaPropria(): Ref {
  return {
    participant: { identity: 'eu', name: 'Eu', isLocal: true, isMicrophoneEnabled: true },
    source: Track.Source.ScreenShare,
    publication: {},
  };
}
function tela(identity: string, name: string): Ref {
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

describe('GradeDeVideo', () => {
  it('mostra a sua própria câmera quando você está sozinho', () => {
    tracks.push(propria());
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);

    const tiles = screen.getAllByTestId('tile-participante');
    expect(tiles).toHaveLength(1);
    expect(tiles[0]?.querySelector('video')).toHaveAttribute('data-identity', 'eu');
  });

  it('avisa que você está sozinho sem esconder o vídeo', () => {
    tracks.push(propria());
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);
    expect(screen.getByText(/Você é a única pessoa aqui/)).toBeInTheDocument();
  });

  it('mostra as iniciais quando você está sozinho e sem câmera', () => {
    // Sem track de câmera publicada não há vídeo para mostrar.
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);
    expect(screen.getByText('E')).toBeInTheDocument();
    expect(screen.queryByTestId('tile-participante')).not.toBeInTheDocument();
  });

  it('mostra os outros na grade e a própria câmera como miniatura', () => {
    tracks.push(propria(), camera('u1', 'Ana'), camera('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);

    // Dois na grade mais a miniatura própria.
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(3);
    expect(screen.queryByTestId('palco')).not.toBeInTheDocument();
  });

  it('marca quem está com o microfone mudo', () => {
    tracks.push(propria(), camera('u1', 'Ana', { isMicrophoneEnabled: false }));
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);
    expect(screen.getAllByTestId('tile-participante')[0]?.querySelector('svg')).toBeTruthy();
  });

  it('promove a tela compartilhada a palco', () => {
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'), camera('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);

    const palco = screen.getByTestId('palco');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    expect(screen.getByText('Bruno está compartilhando a tela')).toBeInTheDocument();
  });

  it('fixar uma pessoa a promove a palco, acima da apresentação', async () => {
    // Fixar é um pedido explícito de quem assiste; ganha da apresentação.
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado="u1|camera" onFixar={vi.fn()} />);

    expect(screen.getByText('Ana está fixado na sua tela')).toBeInTheDocument();
  });

  it('fixar alguém não faz a apresentação sumir', async () => {
    // Ela desce para a faixa, de onde dá para fixá-la por sua vez.
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado="u1|camera" onFixar={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Fixar tela de Bruno' })).toBeInTheDocument();
  });

  it('dá para desafixar a partir do palco', async () => {
    // Sem isto a pessoa fica presa: o alfinete do tile sai de cena junto com
    // o tile que virou palco.
    const onFixar = vi.fn();
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado="u1|camera" onFixar={onFixar} />);

    await userEvent.click(screen.getByRole('button', { name: 'Desafixar Ana' }));
    expect(onFixar).toHaveBeenCalledWith(null);
  });

  it('dá para fixar a apresentação', async () => {
    const onFixar = vi.fn();
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado="u1|camera" onFixar={onFixar} />);

    await userEvent.click(screen.getByRole('button', { name: 'Fixar tela de Bruno' }));
    expect(onFixar).toHaveBeenCalledWith('u2|screen_share');
  });

  it('a apresentação fixada vai para o palco', () => {
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado="u2|screen_share" onFixar={vi.fn()} />);

    const palco = screen.getByTestId('palco');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
  });

  it('não devolve a própria tela nem quando ela desce para a faixa', () => {
    // O espelho infinito vale igual em miniatura.
    tracks.push(propria(), camera('u1', 'Ana'), telaPropria());
    render(<GradeDeVideo layout="automatico" fixado="u1|camera" onFixar={vi.fn()} />);

    expect(screen.getByText('Sua tela')).toBeInTheDocument();
    const videos = screen.getAllByTestId('tile-participante');
    expect(videos.some((t) => t.querySelector('video[data-source="screen_share"]'))).toBe(false);
  });

  it('no mosaico a apresentação não vira palco', () => {
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'));
    render(<GradeDeVideo layout="mosaico" fixado={null} onFixar={vi.fn()} />);

    expect(screen.queryByTestId('palco')).not.toBeInTheDocument();
  });

  it('no destaque os outros somem da tela', () => {
    tracks.push(propria(), camera('u1', 'Ana'), camera('u2', 'Bruno'), tela('u3', 'Carla'));
    render(<GradeDeVideo layout="destaque" fixado={null} onFixar={vi.fn()} />);

    expect(screen.getByTestId('palco')).toBeInTheDocument();
    // Só a miniatura própria sobra; Ana e Bruno saem de cena.
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(1);
  });

  it('pede para fixar ao clicar no alfinete do tile', async () => {
    const onFixar = vi.fn();
    tracks.push(propria(), camera('u1', 'Ana'));
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={onFixar} />);

    await userEvent.click(screen.getByRole('button', { name: 'Fixar Ana' }));
    expect(onFixar).toHaveBeenCalledWith('u1|camera');
  });

  it('não devolve a sua própria tela para você', async () => {
    // Renderizar o próprio compartilhamento gera o espelho infinito: a tela
    // mostra a tela mostrando a tela.
    tracks.push(propria(), camera('u1', 'Ana'), telaPropria());
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);

    const palco = screen.getByTestId('palco');
    expect(palco.querySelector('video')).toBeNull();
    expect(screen.getByText('Você está apresentando')).toBeInTheDocument();
  });

  it('oferece parar de apresentar no lugar da própria tela', async () => {
    tracks.push(propria(), camera('u1', 'Ana'), telaPropria());
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Parar de apresentar' }));
    expect(setScreenShareEnabled).toHaveBeenCalledWith(false);
  });

  it('mostra normalmente a tela de outra pessoa', () => {
    tracks.push(propria(), tela('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);

    const palco = screen.getByTestId('palco');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    expect(screen.queryByText('Você está apresentando')).not.toBeInTheDocument();
  });

  it('descarta placeholders de quem não publicou nada', () => {
    // useTracks devolve placeholders para participantes sem track; o
    // VideoTrack não sabe renderizá-los.
    tracks.push(propria(), camera('u1', 'Ana'), placeholder('u2', 'Bruno'));
    render(<GradeDeVideo layout="automatico" fixado={null} onFixar={vi.fn()} />);
    // Ana na grade + a miniatura própria; Bruno fica de fora.
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(2);
  });
});
