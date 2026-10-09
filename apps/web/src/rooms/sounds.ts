type Note = { hz: number; delay: number };

// Mi4 → Lá4: o mesmo intervalo de antes, uma quarta abaixo. O par agudo
// (Ré5 → Lá5) cortava a conversa e incomodava a cada entrada e saída.
const JOIN: Note[] = [
  { hz: 329.63, delay: 0 },
  { hz: 440, delay: 0.12 },
];

const LEAVE: Note[] = [
  { hz: 440, delay: 0 },
  { hz: 329.63, delay: 0.12 },
];

/**
 * Duas notas iguais: soa como teste de som, e não como alguém entrando ou
 * saindo — quem testa o alto-falante não pode confundir o próprio teste com um
 * aviso da reunião.
 */
const TEST: Note[] = [
  { hz: 659.25, delay: 0 },
  { hz: 659.25, delay: 0.25 },
];

const DURATION = 0.16;
/**
 * Um aviso, não um alarme: com 0.4 o som se sobrepunha à voz de quem falava.
 * O número é amplitude linear, e a percepção de volume não é: 0.1 é um quarto
 * da amplitude (−12 dB), mas soa perto da metade — ainda se ouve sobre a
 * conversa. O teste de som usa o mesmo volume, então ele mostra como o aviso
 * vai soar.
 */
const VOLUME = 0.1;

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  // Tons sintetizados em vez de arquivos: nada para baixar, nada no repositório.
  if (typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  // Política de autoplay: o contexto nasce suspenso até haver um gesto do
  // usuário. Entrar na sala é esse gesto.
  if (context.state === 'suspended') void context.resume();
  return context;
}

function play(notes: Note[], output?: AudioNode): void {
  const ctx = getContext();
  if (!ctx) return;

  for (const note of notes) {
    const start = ctx.currentTime + note.delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.frequency.value = note.hz;

    // Envelope curto: sem a rampa o corte seco produz um estalo audível.
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(VOLUME, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + DURATION);

    oscillator.connect(gain);
    gain.connect(output ?? ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + DURATION);
  }
}

export function playJoinSound(): void {
  play(JOIN);
}

export function playLeaveSound(): void {
  play(LEAVE);
}

/**
 * Toca um som curto no alto-falante escolhido para a reunião.
 *
 * O AudioContext só sabe tocar na saída padrão do sistema. Para chegar a outra,
 * o som vira stream e passa por um <audio> com setSinkId — o mesmo caminho que
 * o LiveKit usa para pôr a voz dos outros no aparelho escolhido. Assim o teste
 * sai exatamente onde a reunião vai sair.
 */
export async function playTestSound(outputId: string): Promise<void> {
  const ctx = getContext();
  if (!ctx) return;

  // Na saída padrão não há desvio a fazer. Sem setSinkId também não: aí nem a
  // reunião consegue escolher alto-falante, e a padrão é onde ela toca.
  const element = outputId && outputId !== 'default' ? new Audio() : null;
  if (!element || typeof element.setSinkId !== 'function') {
    play(TEST);
    return;
  }

  const route = ctx.createMediaStreamDestination();
  element.srcObject = route.stream;
  try {
    await element.setSinkId(outputId);
    await element.play();
  } catch {
    // Aparelho desconectado ou recusado: silêncio é a resposta honesta — tocar
    // na padrão faria parecer que o escolhido funciona.
    element.srcObject = null;
    route.disconnect();
    return;
  }

  play(TEST, route);
  const lastNote = TEST[TEST.length - 1]?.delay ?? 0;
  setTimeout(
    () => {
      element.pause();
      element.srcObject = null;
      route.disconnect();
    },
    (lastNote + DURATION) * 1000 + 100,
  );
}
