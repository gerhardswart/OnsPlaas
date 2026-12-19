import { STORAGE } from './config';

/**
 * How this device plays: on a shared family farm (with its family code), or on
 * its own. Saved on the device.
 */
export interface Family {
  mode: 'online' | 'local';
  code?: string;
}

export function loadFamily(): Family | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE.family) || 'null') as Family | null;
    if (v && (v.mode === 'local' || (v.mode === 'online' && typeof v.code === 'string'))) return v;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveFamily(f: Family) {
  try {
    localStorage.setItem(STORAGE.family, JSON.stringify(f));
  } catch {
    /* ignore */
  }
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A 6-character family code with no look-alike letters (no 0/O, 1/I/L). About 887 million possibilities. */
export function makeCode() {
  const bytes = new Uint32Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Tidy what someone typed into a family code: upper case, no spaces or dashes. */
export function cleanCode(s: string) {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export const isCode = (s: string) => /^[A-HJ-NP-Z2-9]{6}$/.test(s);
