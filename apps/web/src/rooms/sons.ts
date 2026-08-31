type Nota = { hz: number; atraso: number };

const ENTRADA: Nota[] = [
  { hz: 587.33, atraso: 0 },
  { hz: 880, atraso: 0.14 },
];

const SAIDA: Nota[] = [
  { hz: 880, atraso: 0 },
  { hz: 587.33, atraso: 0.14 },
];

const DURACAO = 0.2;
/**
 * Audível sobre a conversa, sem virar alarme. Vale lembrar que o número é
 * amplitude linear: 0.2 soa bem mais que o triplo de 0.06, porque a percepção
 * de volume não é linear.
 */
const VOLUME = 0.2;

let contexto: AudioContext | null = null;

function obterContexto(): AudioContext | null {
  // Tons sintetizados em vez de arquivos: nada para baixar, nada no repositório.
  if (typeof AudioContext === 'undefined') return null;
  contexto ??= new AudioContext();
  // Política de autoplay: o contexto nasce suspenso até haver um gesto do
  // usuário. Entrar na sala é esse gesto.
  if (contexto.state === 'suspended') void contexto.resume();
  return contexto;
}

function tocar(notas: Nota[]): void {
  const ctx = obterContexto();
  if (!ctx) return;

  for (const nota of notas) {
    const inicio = ctx.currentTime + nota.atraso;
    const oscilador = ctx.createOscillator();
    const ganho = ctx.createGain();

    oscilador.frequency.value = nota.hz;

    // Envelope curto: sem a rampa o corte seco produz um estalo audível.
    ganho.gain.setValueAtTime(0.0001, inicio);
    ganho.gain.linearRampToValueAtTime(VOLUME, inicio + 0.01);
    ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + DURACAO);

    oscilador.connect(ganho);
    ganho.connect(ctx.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + DURACAO);
  }
}

/** Duas notas subindo: alguém entrou. */
export function tocarEntrada(): void {
  tocar(ENTRADA);
}

/** Duas notas descendo: alguém saiu. */
export function tocarSaida(): void {
  tocar(SAIDA);
}
