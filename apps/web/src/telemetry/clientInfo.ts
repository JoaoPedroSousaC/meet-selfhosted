import type { TelemetryValue } from '@meet/shared';

// A ordem importa: Edge e Opera também se anunciam como Chrome, e todo mundo
// se anuncia como Safari.
const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Edg\/(\d+)/, 'Edge'],
  [/OPR\/(\d+)/, 'Opera'],
  [/Firefox\/(\d+)/, 'Firefox'],
  [/Chrome\/(\d+)/, 'Chrome'],
  [/Version\/(\d+).*Safari/, 'Safari'],
];

// Android antes de Linux, iPhone antes de Mac: os primeiros contêm os segundos.
const SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Android/, 'Android'],
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X/, 'macOS'],
  [/Linux/, 'Linux'],
];

export function parseUserAgent(ua: string): {
  browser: string | null;
  os: string | null;
  mobile: boolean;
} {
  let browser: string | null = null;
  for (const [pattern, name] of BROWSERS) {
    const version = pattern.exec(ua)?.[1];
    if (version) {
      browser = `${name} ${version}`;
      break;
    }
  }
  const os = SYSTEMS.find(([pattern]) => pattern.test(ua))?.[1] ?? null;
  return { browser, os, mobile: /Mobi|Android|iPhone|iPad|iPod/.test(ua) };
}

type ExtendedNavigator = Navigator & {
  deviceMemory?: number;
  connection?: { effectiveType?: string };
};

/** O ambiente de quem entrou. Só Chrome informa memória e tipo de rede. */
export function describeClient(): Record<string, TelemetryValue> {
  const nav = navigator as ExtendedNavigator;
  return {
    ...parseUserAgent(nav.userAgent),
    cores: nav.hardwareConcurrency ?? null,
    memoryGb: nav.deviceMemory ?? null,
    network: nav.connection?.effectiveType ?? null,
  };
}
