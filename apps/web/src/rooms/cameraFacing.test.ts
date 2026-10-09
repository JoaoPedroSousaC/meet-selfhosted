import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { facingOf, useCameraFacing } from './cameraFacing';

function device(label: string, facingMode?: string[]): MediaDeviceInfo {
  return {
    deviceId: label,
    groupId: '',
    kind: 'videoinput',
    label,
    toJSON: () => ({}),
    ...(facingMode ? { getCapabilities: () => ({ facingMode }) } : {}),
  } as unknown as MediaDeviceInfo;
}

const restartTrack = vi.fn();
// A câmera publicada: o que o navegador diz que ela é agora.
const live = { facing: 'user' as string, label: '' };
const state = {
  cameraOn: true,
  published: true,
  devices: [] as MediaDeviceInfo[],
};

// A mesma publicação a cada render, como no SDK: é a track que muda por dentro.
const publication = {
  videoTrack: {
    restartTrack,
    mediaStreamTrack: {
      getSettings: () => ({ facingMode: live.facing }),
      get label() {
        return live.label;
      },
    },
  },
};

vi.mock('@livekit/components-react', () => ({
  useLocalParticipant: () => ({
    isCameraEnabled: state.cameraOn,
    localParticipant: {
      getTrackPublication: (source: string) =>
        source === 'camera' && state.published ? publication : undefined,
    },
  }),
  useMediaDeviceSelect: () => ({
    devices: state.devices,
    activeDeviceId: '',
    setActiveMediaDevice: vi.fn(),
  }),
}));

beforeEach(() => {
  live.facing = 'user';
  live.label = '';
  state.cameraOn = true;
  state.published = true;
  state.devices = [device('Câmera frontal'), device('Câmera traseira')];
  restartTrack.mockReset().mockImplementation(async ({ facingMode }: { facingMode: string }) => {
    live.facing = facingMode;
  });
});

describe('facingOf', () => {
  it('prefere o que o aparelho declara', () => {
    expect(facingOf(device('camera2 0', ['environment']))).toBe('environment');
    expect(facingOf(device('camera2 1', ['user']))).toBe('user');
  });

  it.each([
    ['Câmera Frontal', 'user'],
    ['Front Camera', 'user'],
    ['camera2 1, facing front', 'user'],
    ['Câmera Traseira', 'environment'],
    ['Back Ultra Wide Camera', 'environment'],
    ['Camera 0, Facing back, Orientation 90', 'environment'],
    ['Rear camera', 'environment'],
  ])('reconhece "%s" pelo nome', (label, facing) => {
    expect(facingOf(device(label))).toBe(facing);
  });

  it.each(['FaceTime HD Camera', 'Logitech C920', 'OBS Virtual Camera', ''])(
    'não inventa lado para a webcam "%s"',
    (label) => {
      expect(facingOf(device(label))).toBeNull();
    },
  );
});

describe('useCameraFacing', () => {
  it('só oferece virar quando há câmera frontal e traseira', () => {
    const { result, rerender } = renderHook(() => useCameraFacing());
    expect(result.current.canFlip).toBe(true);

    state.devices = [device('FaceTime HD Camera'), device('Logitech C920')];
    rerender();
    expect(result.current.canFlip).toBe(false);
  });

  it('parte do lado da câmera que está no ar', () => {
    live.facing = 'environment';
    const { result } = renderHook(() => useCameraFacing());
    expect(result.current.facing).toBe('environment');
  });

  it('vira a câmera reiniciando a mesma track', async () => {
    const { result } = renderHook(() => useCameraFacing());

    let now: string | undefined;
    await act(async () => {
      now = await result.current.switchTo('environment');
    });

    expect(restartTrack).toHaveBeenCalledWith({ facingMode: 'environment' });
    expect(now).toBe('environment');
    expect(result.current.facing).toBe('environment');
  });

  it('diz o lado que o navegador entregou, não o que foi pedido', async () => {
    // facingMode é preferência: sem câmera traseira, o navegador devolve a
    // mesma frontal em vez de falhar.
    restartTrack.mockResolvedValue(undefined);
    const { result } = renderHook(() => useCameraFacing());

    await act(async () => {
      await result.current.switchTo('environment');
    });

    expect(result.current.facing).toBe('user');
  });

  it('volta ao lado anterior quando a troca falha', async () => {
    restartTrack.mockRejectedValue(new Error('NotReadableError'));
    const { result } = renderHook(() => useCameraFacing());

    await act(async () => {
      await expect(result.current.switchTo('environment')).rejects.toThrow();
    });

    expect(result.current.facing).toBe('user');
  });

  it('com a câmera desligada não há o que virar', async () => {
    state.cameraOn = false;
    const { result } = renderHook(() => useCameraFacing());

    expect(result.current.cameraOn).toBe(false);
    await act(async () => {
      await result.current.switchTo('environment');
    });
    expect(restartTrack).not.toHaveBeenCalled();
  });
});
