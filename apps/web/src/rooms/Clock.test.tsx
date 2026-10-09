import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from './Clock';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Clock', () => {
  it('mostra a hora em HH:MM', () => {
    vi.setSystemTime(new Date(2026, 9, 9, 9, 5, 30));
    render(<Clock />);
    expect(screen.getByText('09:05')).toBeInTheDocument();
  });

  it('vira o minuto quando ele vira, e não um minuto depois', () => {
    vi.setSystemTime(new Date(2026, 9, 9, 14, 32, 50));
    render(<Clock />);

    act(() => void vi.advanceTimersByTime(10_000));

    expect(screen.getByText('14:33')).toBeInTheDocument();
  });

  it('continua andando com a reunião aberta', () => {
    vi.setSystemTime(new Date(2026, 9, 9, 14, 32, 0));
    render(<Clock />);

    act(() => void vi.advanceTimersByTime(3 * 60_000));

    expect(screen.getByText('14:35')).toBeInTheDocument();
  });
});
