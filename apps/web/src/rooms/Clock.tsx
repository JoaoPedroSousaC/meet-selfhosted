import { useEffect, useState, type JSX } from 'react';

const MINUTE = 60_000;

function format(now: number): string {
  return new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** A hora atual em HH:MM, que acompanha a reunião enquanto ela dura. */
export function useClock(): string {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    // Agendado para a virada do minuto, e não a cada 60s a partir de agora: um
    // intervalo fixo deixaria o relógio até um minuto atrasado em relação ao
    // do sistema, que está logo ali no canto da tela.
    function schedule(): void {
      timer = setTimeout(
        () => {
          setNow(Date.now());
          schedule();
        },
        MINUTE - (Date.now() % MINUTE),
      );
    }
    schedule();
    return () => clearTimeout(timer);
  }, []);

  return format(now);
}

export function Clock({ className }: { className?: string }): JSX.Element {
  return <span className={className}>{useClock()}</span>;
}
