import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceSelector } from './DeviceSelector';

const setActiveMediaDevice = vi.fn();
const state = {
  devices: [
    { deviceId: 'mic1', label: 'Microfone do headset', kind: 'audioinput' },
    { deviceId: 'mic2', label: 'Microfone interno', kind: 'audioinput' },
  ] as MediaDeviceInfo[],
  activeDeviceId: 'mic1',
};

vi.mock('@livekit/components-react', () => ({
  useMediaDeviceSelect: () => ({
    devices: state.devices,
    activeDeviceId: state.activeDeviceId,
    setActiveMediaDevice,
  }),
}));

beforeEach(() => {
  setActiveMediaDevice.mockReset();
  state.activeDeviceId = 'mic1';
});

describe('DeviceSelector', () => {
  it('mantém a lista fechada até ser aberta', () => {
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    expect(screen.queryByText('Microfone interno')).not.toBeInTheDocument();
  });

  it('lista os dispositivos ao abrir', async () => {
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByRole('menuitemradio', { name: 'Microfone do headset' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Microfone interno' })).toBeInTheDocument();
  });

  it('marca o dispositivo em uso', async () => {
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByRole('menuitemradio', { name: 'Microfone do headset' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('troca o dispositivo sem sair da chamada', async () => {
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Microfone interno' }));

    expect(setActiveMediaDevice).toHaveBeenCalledWith('mic2');
  });

  it('fecha a lista depois de escolher', async () => {
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Microfone interno' }));

    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });

  it('fecha com Escape', async () => {
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });

  it('usa um rótulo genérico quando o navegador não informa o nome', async () => {
    state.devices = [{ deviceId: 'x', label: '', kind: 'audioinput' } as MediaDeviceInfo];
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByRole('menuitemradio', { name: 'Dispositivo 1' })).toBeInTheDocument();
  });
});
