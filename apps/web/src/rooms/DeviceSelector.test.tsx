import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceSelector } from './DeviceSelector';

const setActiveMediaDevice = vi.fn();
const setActiveOutput = vi.fn();
const state = {
  devices: [
    { deviceId: 'mic1', label: 'Microfone do headset', kind: 'audioinput' },
    { deviceId: 'mic2', label: 'Microfone interno', kind: 'audioinput' },
  ] as MediaDeviceInfo[],
  activeDeviceId: 'mic1',
  // Nível vindo do LiveKit, entre 0 e 1: é o que o medidor desenha.
  volume: 0,
  micOn: true,
};

// O hook de verdade devolve só os dispositivos do tipo pedido, e um setter por
// tipo — é o que separa trocar de microfone de trocar de alto-falante.
vi.mock('@livekit/components-react', () => ({
  useMediaDeviceSelect: ({ kind }: { kind: MediaDeviceKind }) => ({
    devices: state.devices.filter((d) => d.kind === kind),
    activeDeviceId: state.activeDeviceId,
    setActiveMediaDevice: kind === 'audiooutput' ? setActiveOutput : setActiveMediaDevice,
  }),
  useLocalParticipant: () => ({
    isMicrophoneEnabled: state.micOn,
    localParticipant: { getTrackPublication: () => ({ audioTrack: {} }) },
  }),
  useMultibandTrackVolume: () => [state.volume],
}));

beforeEach(() => {
  setActiveMediaDevice.mockReset();
  setActiveOutput.mockReset();
  state.activeDeviceId = 'mic1';
  state.volume = 0;
  state.micOn = true;
  state.devices = [
    { deviceId: 'mic1', label: 'Microfone do headset', kind: 'audioinput' },
    { deviceId: 'mic2', label: 'Microfone interno', kind: 'audioinput' },
  ] as MediaDeviceInfo[];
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

  it('mostra o quanto o microfone está captando', async () => {
    state.volume = 0.4;
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    const meter = screen.getByRole('meter', { name: 'Nível do microfone' });
    expect(meter).toHaveAttribute('aria-valuenow', '40');
  });

  it('com o microfone desligado convida a ligá-lo, em vez de medir silêncio', async () => {
    state.micOn = false;
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByText('Ligue e teste seu microfone')).toBeInTheDocument();
    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
  });

  it('com o microfone ligado o convite dá lugar ao medidor', async () => {
    state.volume = 0.3;
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.queryByText('Ligue e teste seu microfone')).not.toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Nível do microfone' })).toBeInTheDocument();
  });

  it('não põe medidor de som no menu da câmera', async () => {
    state.devices = [
      { deviceId: 'cam1', label: 'Webcam integrada', kind: 'videoinput' },
    ] as MediaDeviceInfo[];
    render(<DeviceSelector kind="videoinput" label="Trocar câmera" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar câmera' }));

    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
  });

  it('diz qual entrada é a escolhida pelo sistema', async () => {
    state.devices = [
      { deviceId: 'default', label: 'Padrão', kind: 'audioinput' },
      { deviceId: 'mic2', label: 'Microfone interno', kind: 'audioinput' },
    ] as MediaDeviceInfo[];
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" />);
    await userEvent.click(screen.getByRole('button', { name: 'Trocar microfone' }));

    expect(screen.getByText('Padrão do sistema')).toBeInTheDocument();
  });

  it('a pílula diz qual aparelho está em uso', () => {
    render(<DeviceSelector kind="audioinput" label="Trocar microfone" variant="pill" />);

    expect(
      screen.getByRole('button', { name: /Trocar microfone.*Microfone do headset/ }),
    ).toBeInTheDocument();
  });

  it('a pílula de alto-falante troca a saída de som', async () => {
    state.devices = [
      { deviceId: 'out1', label: 'Alto-falantes internos', kind: 'audiooutput' },
      { deviceId: 'out2', label: 'Fone Bluetooth', kind: 'audiooutput' },
    ] as MediaDeviceInfo[];
    state.activeDeviceId = 'out1';
    render(<DeviceSelector kind="audiooutput" label="Trocar alto-falante" variant="pill" />);

    await userEvent.click(screen.getByRole('button', { name: /Trocar alto-falante/ }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Fone Bluetooth' }));

    expect(setActiveOutput).toHaveBeenCalledWith('out2');
    expect(setActiveMediaDevice).not.toHaveBeenCalled();
  });

  it('sem saídas o navegador não ganha pílula de alto-falante', () => {
    // Safari e Firefox não expõem audiooutput: sem saídas, sem pílula.
    const { container } = render(
      <DeviceSelector kind="audiooutput" label="Trocar alto-falante" variant="pill" />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
