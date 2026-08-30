import { render, screen } from '@testing-library/react';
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

vi.mock('@livekit/components-react', () => ({
  useTracks: () => tracks,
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
});

describe('GradeDeVideo', () => {
  it('avisa quando você é a única pessoa na sala', () => {
    tracks.push(propria());
    render(<GradeDeVideo />);
    expect(screen.getByText('Você é a única pessoa aqui')).toBeInTheDocument();
  });

  it('não mostra a miniatura própria quando não há mais ninguém', () => {
    // Sozinho, a própria câmera já é o conteúdo central — repetir seria ruído.
    tracks.push(propria());
    render(<GradeDeVideo />);
    expect(screen.queryByTestId('tile-participante')).not.toBeInTheDocument();
  });

  it('mostra os outros na grade e a própria câmera como miniatura', () => {
    tracks.push(propria(), camera('u1', 'Ana'), camera('u2', 'Bruno'));
    render(<GradeDeVideo />);

    // Dois na grade mais a miniatura própria.
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(3);
    expect(screen.queryByTestId('palco')).not.toBeInTheDocument();
  });

  it('marca quem está com o microfone mudo', () => {
    tracks.push(propria(), camera('u1', 'Ana', { isMicrophoneEnabled: false }));
    render(<GradeDeVideo />);
    expect(screen.getAllByTestId('tile-participante')[0]?.querySelector('svg')).toBeTruthy();
  });

  it('promove a tela compartilhada a palco', () => {
    tracks.push(propria(), camera('u1', 'Ana'), tela('u2', 'Bruno'), camera('u2', 'Bruno'));
    render(<GradeDeVideo />);

    const palco = screen.getByTestId('palco');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    expect(screen.getByText('Bruno está compartilhando a tela')).toBeInTheDocument();
  });

  it('descarta placeholders de quem não publicou nada', () => {
    // useTracks devolve placeholders para participantes sem track; o
    // VideoTrack não sabe renderizá-los.
    tracks.push(propria(), camera('u1', 'Ana'), placeholder('u2', 'Bruno'));
    render(<GradeDeVideo />);
    // Ana na grade + a miniatura própria; Bruno fica de fora.
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(2);
  });
});
