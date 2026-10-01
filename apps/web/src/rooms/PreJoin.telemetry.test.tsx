import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { drainMediaErrors } from '../telemetry/pendingErrors';
import { PreJoin } from './PreJoin';

describe('PreJoin — telemetria', () => {
  it('guarda o erro de permissão para seguir com a telemetria', async () => {
    const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(denied),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });
    drainMediaErrors();

    render(<PreJoin roomName="abc-defg-hij" onJoin={() => undefined} />);
    await screen.findByText(/Sem acesso à câmera e ao microfone/);

    const reported = drainMediaErrors().map((e) => `${e.kind}:${e.error}`);
    expect(reported.sort()).toEqual(['camera:NotAllowedError', 'microphone:NotAllowedError']);
  });
});
