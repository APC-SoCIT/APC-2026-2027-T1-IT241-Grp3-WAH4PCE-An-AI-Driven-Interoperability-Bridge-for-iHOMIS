/**
 * System-name normalization for transfer routing.
 *
 * Callers refer to the two built-in systems in many spellings
 * ("WAH", "wah-hospital", "WAH_HOSPITAL", "iHOMIS", "ihomis", "org-portal", ...).
 * Comparing raw strings silently routes a transfer to the wrong side, so every
 * routing decision should go through normalizeSystem() first.
 *
 * Unknown names (dynamic partner organizations) pass through trimmed but otherwise unchanged.
 */

export const SYSTEM_WAH = 'WAH';
export const SYSTEM_IHOMIS = 'iHOMIS';
export const SYSTEM_WAHTERMELON = 'WAHTERMELON';

export type TransferDirection = 'wah_to_ihomis' | 'ihomis_to_wah' | 'other';

const WAH_ALIASES = new Set(['wah', 'wahhospital']);
const IHOMIS_ALIASES = new Set(['ihomis', 'ihomisportal', 'orgportal']);
const WAHTERMELON_ALIASES = new Set(['wahtermelon', 'watermelon', 'wahpartner', 'eduwah']);

/** Lowercase and drop separators so "WAH_HOSPITAL", "wah-hospital" and "Wah Hospital" compare equal. */
function key(name: string): string {
  return name.toLowerCase().replace(/[\s_-]+/g, '');
}

export function normalizeSystem(name: unknown): string {
  if (typeof name !== 'string') return '';
  const trimmed = name.trim();
  const k = key(trimmed);
  if (WAH_ALIASES.has(k)) return SYSTEM_WAH;
  if (IHOMIS_ALIASES.has(k)) return SYSTEM_IHOMIS;
  if (WAHTERMELON_ALIASES.has(k)) return SYSTEM_WAHTERMELON;
  return trimmed;
}

export function isWAH(name: unknown): boolean {
  return normalizeSystem(name) === SYSTEM_WAH;
}

/** Direction of a transfer between the two built-in systems; 'other' when either side is a partner org. */
export function directionOf(source: unknown, destination: unknown): TransferDirection {
  const s = normalizeSystem(source);
  const d = normalizeSystem(destination);
  if (s === SYSTEM_WAH && d === SYSTEM_IHOMIS) return 'wah_to_ihomis';
  if (s === SYSTEM_IHOMIS && d === SYSTEM_WAH) return 'ihomis_to_wah';
  return 'other';
}
