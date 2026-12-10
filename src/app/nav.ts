/**
 * Navigation configuration.
 *
 * The File A reference shows a 12-button icon rail. The original application
 * had 17 views. Every one of them is preserved:
 *
 *  - the 12 rail slots map 1:1 onto the File A buttons;
 *  - the remaining 5 views live in the rail's lower cluster and in the command
 *    palette, so nothing is dropped.
 */

export interface NavItem {
  id: string;
  label: string;
  /** Glyph shown in the rail. */
  ico: string;
  /** The 7.5px caption under the glyph. */
  caption: string;
  /** Badge key resolved at render time. */
  badge?: 'queue' | 'reviews' | 'weak';
  /** Route path. */
  path: string;
  /** Grouping in the rail. */
  group: 'primary' | 'secondary';
  /** Palette keywords. */
  keywords?: string;
}

/** The 12 primary rail slots, in File A order. */
export const PRIMARY_NAV: NavItem[] = [
  { id: 'today', label: 'Today', ico: '●', caption: 'TODAY', path: '/', group: 'primary', keywords: 'workbench home start' },
  { id: 'queue', label: 'Lab Queue', ico: '▣', caption: 'QUEUE', path: '/queue', group: 'primary', badge: 'queue', keywords: 'queue practice list' },
  { id: 'search', label: 'Search Labs', ico: '⌕', caption: 'SEARCH', path: '/search', group: 'primary', keywords: 'find filter browse' },
  { id: 'chains', label: 'Attack Chains', ico: '⚓', caption: 'CHAIN', path: '/chains', group: 'primary', keywords: 'chain multi-step attack' },
  { id: 'vulnerabilities', label: 'Vulnerabilities', ico: '▤', caption: 'BRIEF', path: '/vulnerabilities', group: 'primary', keywords: 'briefing concept explain' },
  { id: 'reviews', label: 'Reviews', ico: '↺', caption: 'REVIEW', path: '/reviews', group: 'primary', badge: 'reviews', keywords: 'spaced retention due' },
  { id: 'kb', label: 'Knowledge Base', ico: '✎', caption: 'NOTES', path: '/kb', group: 'primary', keywords: 'writeup notes personal' },
  { id: 'mastery', label: 'Mastery', ico: '✔', caption: 'MASTERY', path: '/mastery', group: 'primary', keywords: 'progress score bars' },
  { id: 'weaknesses', label: 'Weaknesses', ico: '⚠', caption: 'WEAK', path: '/weaknesses', group: 'primary', badge: 'weak', keywords: 'gaps detected' },
  { id: 'assessment', label: 'Blind Assessment', ico: '⚑', caption: 'ASSESS', path: '/assessment', group: 'secondary', keywords: 'assessment exam mystery lab' },
  { id: 'bughunter', label: 'Bug Hunter Mode', ico: '⚙', caption: 'BUGHUNT', path: '/bughunter', group: 'secondary', keywords: 'bug hunter findings report' },
  { id: 'platforms', label: 'Lab Platforms', ico: '⊕', caption: 'SRC', path: '/platforms', group: 'secondary', keywords: 'sources platforms directory' },
];

/** The views that have no File A rail slot but must stay reachable. */
export const SECONDARY_NAV: NavItem[] = [
  { id: 'methodology', label: 'Methodology', ico: '⌗', caption: 'METHOD', path: '/methodology', group: 'secondary', keywords: 'hunting recon surface discovery' },
  { id: 'hunter', label: 'Hunter Skills', ico: '◈', caption: 'HUNTER', path: '/hunter', group: 'secondary', keywords: 'skills profile hunting' },
  { id: 'blindpractice', label: 'Blind Practice', ico: '◎', caption: 'BLIND', path: '/blind', group: 'secondary', keywords: 'blind practice unidentified' },
  { id: 'history', label: 'History', ico: '⌗', caption: 'HIST', path: '/history', group: 'secondary', keywords: 'activity log events' },
  { id: 'workbench', label: 'Web Workbench', ico: '⊞', caption: 'WB', path: '/workbench', group: 'secondary', keywords: 'bookmarks resources browser tools' },
  { id: 'data', label: 'Data', ico: '⤓', caption: 'DATA', path: '/data', group: 'secondary', keywords: 'export import backup validate data' },
];

/** Every navigation item, primary first. */
export const ALL_NAV: NavItem[] = [...PRIMARY_NAV, ...SECONDARY_NAV];

/** The rail clusters, in render order. */
export const NAV_GROUPS: NavItem[][] = [
  PRIMARY_NAV.filter((n) => n.id !== 'assessment' && n.id !== 'bughunter' && n.id !== 'platforms'),
  [PRIMARY_NAV.find((n) => n.id === 'assessment')!, PRIMARY_NAV.find((n) => n.id === 'bughunter')!, PRIMARY_NAV.find((n) => n.id === 'platforms')!],
  SECONDARY_NAV,
];

/** Route table for react-router. */
export const ROUTES: { path: string; label: string }[] = ALL_NAV.map((n) => ({ path: n.path, label: n.label }));
