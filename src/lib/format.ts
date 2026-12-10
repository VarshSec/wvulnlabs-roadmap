/** Display formatting helpers shared by the views. */

import type { Lab, LabStatus, ResourceType } from '@shared/types/index.js';

/** `PortSwigger` from a platform id, using the catalogue metadata. */
export function platformName(platformMeta: Record<string, { name: string }>, id: string): string {
  return platformMeta[id]?.name ?? id;
}

/** Platform colour, used for the small diamond marker. */
export function platformColor(platformMeta: Record<string, { name: string; c: string }>, id: string): string {
  return platformMeta[id]?.c ?? '#aebab2';
}

/** The chip class for a practice-mode tier. */
export function typeChipClass(type: string): string {
  switch (type) {
    case 'guided':
      return 'chip guided';
    case 'blind':
      return 'chip blind';
    case 'intermediate':
      return 'chip inter';
    case 'second':
    case 'ctf':
    case 'local':
      return 'chip pool';
    default:
      return 'chip';
  }
}

/** The uppercase label for a practice-mode tier. */
export function typeLabel(type: string): string {
  switch (type) {
    case 'guided':
      return 'GUIDED';
    case 'blind':
      return 'BLIND';
    case 'intermediate':
      return 'INTERMEDIATE';
    case 'second':
      return 'SECOND SOURCE';
    case 'ctf':
      return 'CTF';
    case 'local':
      return 'LOCAL';
    default:
      return String(type ?? '').toUpperCase();
  }
}

/** The chip class for a resource type. */
export function resourceChipClass(rt: ResourceType): string {
  switch (rt) {
    case 'LAB':
      return 'chip';
    case 'POOL':
      return 'chip pool';
    case 'ASSESSMENT':
      return 'chip inter';
    case 'HUNT':
      return 'chip blind';
    default:
      return 'chip';
  }
}

/** The status pill label for a lab status. */
export function statusLabel(status: LabStatus): string {
  switch (status) {
    case 'solved':
      return 'solved';
    case 'failed':
      return 'failed';
    case 'in_progress':
      return 'in progress';
    default:
      return 'available';
  }
}

/** The status pill CSS modifier. */
export function statusClass(status: LabStatus): string {
  if (status === 'solved') return 'rs solved';
  if (status === 'failed') return 'rs failed';
  return 'rs';
}

/** The environment label for a lab. */
export function environmentLabel(l: Lab): string {
  if (l.environment === 'local' || l.local) return 'LOCAL';
  return 'REMOTE';
}

/** Access-requirement label. */
export function accessLabel(l: Lab): string {
  const acc = l.acc ?? (l.local ? 'LOCAL' : 'FREE');
  if (acc === 'FREE_ACCOUNT') return 'FREE ACCOUNT';
  if (acc === 'FREEMIUM') return 'FREEMIUM';
  return String(acc).toUpperCase();
}

/** `1h 20m` style estimate from minutes. */
export function minutesLabel(m?: number): string {
  const minutes = m ?? 30;
  const h = Math.floor(minutes / 60);
  const mm = minutes % 60;
  if (h > 0) return `${h}h${mm ? ` ${mm}m` : ''}`;
  return `${mm}m`;
}

/** Percentage, clamped to 0–100. */
export function clampPct(pct: number): number {
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/** A short, human label for the mastery bar rows. */
export const MASTERY_BAR_ROWS: { key: string; label: string }[] = [
  { key: 'concept', label: 'CONCEPT' },
  { key: 'guided', label: 'GUIDED' },
  { key: 'practical', label: 'PRACTICAL' },
  { key: 'blind', label: 'BLIND' },
  { key: 'explanation', label: 'EXPLAIN' },
  { key: 'retention', label: 'RETENTION' },
];
