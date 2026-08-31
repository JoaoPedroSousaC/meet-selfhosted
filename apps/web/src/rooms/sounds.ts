type Note = { hz: number; delay: number };

const JOIN: Note[] = [
  { hz: 587.33, delay: 0 },
  { hz: 880, delay: 0.14 },
];

const LEAVE: Note[] = [
  { hz: 880, delay: 0 },
  { hz: 587.33, delay: 0.14 },
];

const DURATION = 0.2;
/**
 * Audível sobre a conversa, sem virar alarme. Vale lembrar que o número é
 * amplitude linear: 0.2 soa bem mais que o triplo de 0.06, porque a percepção
 * de volume não é linear.
 */
const VOLUME = 0.4;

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

function play(notes: Note[]): void {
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
    gain.connect(ctx.destination);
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
