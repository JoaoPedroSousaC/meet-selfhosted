import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceOptions, MicLevel, OutputSection } from './DeviceSelector';

const setActiveMediaDevice = vi.fn();
const setActiveOutput = vi.fn();
const playTestSound = vi.fn();
const state = {
  devices: [] as MediaDeviceInfo[],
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

vi.mock('./sounds', () => ({ playTestSound: (id: string) => playTestSound(id) }));

const MICS = [
  { deviceId: 'mic1', label: 'Microfone do headset', kind: 'audioinput' },
  { deviceId: 'mic2', label: 'Microfone interno', kind: 'audioinput' },
] as MediaDeviceInfo[];

const OUTPUTS = [
  { deviceId: 'out1', label: 'Alto-falantes internos', kind: 'audiooutput' },
  { deviceId: 'out2', label: 'Fone Bluetooth', kind: 'audiooutput' },
] as MediaDeviceInfo[];

beforeEach(() => {
  setActiveMediaDevice.mockReset();
  setActiveOutput.mockReset();
  playTestSound.mockReset();
  state.activeDeviceId = 'mic1';
  state.volume = 0;
  state.micOn = true;
  state.devices = [...MICS];
});

describe('DeviceOptions', () => {
  it('no menu lista os aparelhos como itens de menu', () => {
    render(<DeviceOptions kind="audioinput" label="Microfone" mode="menu" />);

    const group = screen.getByRole('group', { name: 'Microfone' });
    expect(
      within(group).getByRole('menuitemradio', { name: 'Microfone do headset' }),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole('menuitemradio', { name: 'Microfone interno' }),
    ).toBeInTheDocument();
  });

  it('no painel do celular lista os aparelhos como opções de rádio', () => {
    render(<DeviceOptions kind="audioinput" label="Microfone" mode="sheet" />);

    const group = screen.getByRole('radiogroup', { name: 'Microfone' });
    expect(within(group).getByRole('radio', { name: 'Microfone interno' })).toBeInTheDocument();
  });

  it('marca o aparelho em uso', () => {
    render(<DeviceOptions kind="audioinput" label="Microfone" mode="menu" />);

    expect(screen.getByRole('menuitemradio', { name: 'Microfone do headset' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Microfone interno' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('troca o aparelho sem sair da chamada', async () => {
    render(<DeviceOptions kind="audioinput" label="Microfone" mode="menu" />);
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Microfone interno' }));

    expect(setActiveMediaDevice).toHaveBeenCalledWith('mic2');
  });

  it('usa um rótulo genérico quando o navegador não informa o nome', () => {
    state.devices = [{ deviceId: 'x', label: '', kind: 'audioinput' } as MediaDeviceInfo];
    render(<DeviceOptions kind="audioinput" label="Microfone" mode="menu" />);

    expect(screen.getByRole('menuitemradio', { name: 'Dispositivo 1' })).toBeInTheDocument();
  });

  it('diz qual entrada é a escolhida pelo sistema', () => {
    state.devices = [
      { deviceId: 'default', label: 'Padrão', kind: 'audioinput' },
      { deviceId: 'mic2', label: 'Microfone interno', kind: 'audioinput' },
    ] as MediaDeviceInfo[];
    render(<DeviceOptions kind="audioinput" label="Microfone" mode="menu" />);

    expect(screen.getByText('Padrão do sistema')).toBeInTheDocument();
  });

  it('a lista de alto-falantes troca a saída de som, não o microfone', async () => {
    state.devices = [...OUTPUTS];
    state.activeDeviceId = 'out1';
    render(<DeviceOptions kind="audiooutput" label="Saída de som" mode="menu" />);

    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Fone Bluetooth' }));

    expect(setActiveOutput).toHaveBeenCalledWith('out2');
    expect(setActiveMediaDevice).not.toHaveBeenCalled();
  });
});

describe('MicLevel', () => {
  it('mostra o quanto o microfone está captando', () => {
    state.volume = 0.4;
    render(<MicLevel mode="menu" />);

    const meter = screen.getByRole('meter', { name: 'Nível do microfone' });
    expect(meter).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('fale para testar')).toBeInTheDocument();
  });

  it('com o microfone desligado convida a ligá-lo, em vez de medir silêncio', () => {
    state.micOn = false;
    render(<MicLevel mode="menu" />);

    expect(screen.getByText('Ligue o microfone para testar')).toBeInTheDocument();
    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
  });
});

describe('OutputSection', () => {
  it('sem saídas listadas não aparece — é o caso do iPhone e do Safari', () => {
    const { container } = render(<OutputSection mode="menu" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lista as saídas de som quando o navegador as informa', () => {
    state.devices = [...MICS, ...OUTPUTS];
    render(<OutputSection mode="sheet" />);

    const group = screen.getByRole('radiogroup', { name: 'Saída de som' });
    expect(within(group).getByRole('radio', { name: 'Fone Bluetooth' })).toBeInTheDocument();
  });

  it('testa o som no alto-falante em uso', async () => {
    state.devices = [...MICS, ...OUTPUTS];
    state.activeDeviceId = 'out2';
    render(<OutputSection mode="menu" withTest />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Testar som' }));

    expect(playTestSound).toHaveBeenCalledWith('out2');
  });

  it('só oferece o teste de som onde ele foi pedido', () => {
    state.devices = [...MICS, ...OUTPUTS];
    render(<OutputSection mode="sheet" />);

    expect(screen.queryByRole('button', { name: 'Testar som' })).not.toBeInTheDocument();
  });
});
