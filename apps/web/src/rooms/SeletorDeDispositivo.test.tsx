import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SeletorDeDispositivo } from './SeletorDeDispositivo';

const setActiveMediaDevice = vi.fn();
const estado = {
  devices: [
    { deviceId: 'mic1', label: 'Microfone do headset', kind: 'audioinput' },
    { deviceId: 'mic2', label: 'Microfone interno', kind: 'audioinput' },
  ] as MediaDeviceInfo[],
  activeDeviceId: 'mic1',
};

vi.mock('@livekit/components-react', () => ({
  useMediaDeviceSelect: () => ({
    devices: estado.devices,
    activeDeviceId: estado.activeDeviceId,
    setActiveMediaDevice,
  }),
}));

beforeEach(() => {
  setActiveMediaDevice.mockReset();
  estado.activeDeviceId = 'mic1';
});

describe('SeletorDeDispositivo', () => {
  it('mantém a lista fechada até ser aberta', () => {
    render(<SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />);
    expect(screen.queryByText('Microfone interno')).not.toBeInTheDocument();
  });

  it('lista os dispositivos ao abrir', async () => {
    render(<SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByRole('menuitemradio', { name: 'Microfone do headset' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Microfone interno' })).toBeInTheDocument();
  });

  it('marca o dispositivo em uso', async () => {
    render(<SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByRole('menuitemradio', { name: 'Microfone do headset' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('troca o dispositivo sem sair da chamada', async () => {
    render(<SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Microfone interno' }));

    expect(setActiveMediaDevice).toHaveBeenCalledWith('mic2');
  });

  it('fecha a lista depois de escolher', async () => {
    render(<SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Microfone interno' }));

    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });

  it('fecha com Escape', async () => {
    render(<SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });

  it('usa um rótulo genérico quando o navegador não informa o nome', async () => {
    // Sem permissão concedida o navegador devolve label vazio.
    estado.devices = [{ deviceId: 'x', label: '', kind: 'audioinput' } as MediaDeviceInfo];
    render(<SeletorDeDispositivo kind="audioinput" rotulo="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByRole('menuitemradio', { name: 'Dispositivo 1' })).toBeInTheDocument();
  });
});
