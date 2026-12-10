/**
 * Test fixtures.
 *
 * A small, hand-built catalogue and progress snapshot so the engine tests
 * assert on known values rather than on whatever the real catalogue happens
 * to contain.
 */

import type { Catalog, Lab, Progress, Vulnerability } from '../../shared/types/index.js';
import { emptyProgress } from '../../shared/engine/index.js';

export function makeLab(overrides: Partial<Lab> & { id: string }): Lab {
  return {
    title: overrides.id,
    url: `https://example.invalid/${overrides.id}`,
    v: 'sqli',
    plat: 'portswigger',
    resourceType: 'LAB',
    type: 'intermediate',
    difficulty: 'intermediate',
    estimatedMinutes: 30,
    individualChallenge: true,
    ...overrides,
  } as Lab;
}

export function makeVuln(overrides: Partial<Vulnerability> & { key: string }): Vulnerability {
  return {
    name: overrides.key,
    tag: 'TAG',
    kg: [],
    summary: '',
    points: [],
    quiz: [],
    ...overrides,
  } as Vulnerability;
}

/** A catalogue with a controlled set of labs and vulnerabilities. */
export function makeCatalog(): Catalog {
  return {
    labs: [
      makeLab({ id: 'g1', v: 'sqli', type: 'guided', difficulty: 'intro', plat: 'portswigger' }),
      makeLab({ id: 'g2', v: 'sqli', type: 'guided', difficulty: 'easy', plat: 'dvwa' }),
      makeLab({ id: 'i1', v: 'sqli', type: 'intermediate', difficulty: 'intermediate', plat: 'portswigger' }),
      makeLab({ id: 'i2', v: 'sqli', type: 'intermediate', difficulty: 'medium', plat: 'juiceshop' }),
      makeLab({ id: 'i3', v: 'sqli', type: 'intermediate', difficulty: 'intermediate', plat: 'webgoat' }),
      makeLab({ id: 'b1', v: 'sqli', type: 'blind', difficulty: 'practitioner', plat: 'portswigger' }),
      makeLab({ id: 's1', v: 'sqli', type: 'second', difficulty: 'hard', plat: 'webgoat' }),
      makeLab({ id: 'x1', v: 'xss', type: 'intermediate', difficulty: 'intermediate', plat: 'portswigger' }),
      makeLab({ id: 'p1', v: 'xss', resourceType: 'POOL', type: 'guided', plat: 'portswigger' }),
    ],
    vulnerabilities: [
      makeVuln({ key: 'sqli', name: 'SQL Injection', tag: 'SQLi', day: 4 }),
      makeVuln({ key: 'xss', name: 'Cross-Site Scripting', tag: 'XSS', day: 5 }),
    ],
    categories: [
      { id: 'injection', name: 'Injection', order: 1, desc: '' },
      { id: 'xss', name: 'Cross-Site Scripting', order: 2, desc: '' },
    ],
    platforms: [
      { n: 'PortSwigger', u: 'https://portswigger.net', t: 'ONLINE_LAB', a: 'FREE', web: 1, note: '' },
      { n: 'OWASP DVWA', u: 'https://github.com/digininja/DVWA', t: 'VULN_APP', a: 'LOCAL', web: 1, note: '' },
      { n: 'OWASP Juice Shop', u: 'https://owasp.org/www-project-juice-shop/', t: 'VULN_APP', a: 'LOCAL', web: 1, note: '' },
      { n: 'OWASP WebGoat', u: 'https://owasp.org/www-project-webgoat/', t: 'VULN_APP', a: 'LOCAL', web: 1, note: '' },
    ],
    platformMeta: {
      portswigger: { name: 'PortSwigger', c: '#4ee08a' },
      dvwa: { name: 'OWASP DVWA', c: '#e0a84e' },
      juiceshop: { name: 'OWASP Juice Shop', c: '#4ee08a' },
      webgoat: { name: 'OWASP WebGoat', c: '#4ee08a' },
    },
    variants: [],
    techniques: [],
    chains: [],
    huntStages: [],
    hunts: [],
    assessments: [],
    bugHunterTargets: [],
    workbenchResources: [],
    vulnCategory: { sqli: 'injection', xss: 'xss' },
    vulnTech: {},
    topicUrls: {},
    briefs: {},
    hints: { sqli: ['hint one', 'hint two'], xss: ['xss hint'] },
    methods: {},
    masteryWeights: { concept: 15, guided: 15, practical: 30, blind: 25, explanation: 10, retention: 5 },
    reviewSteps: [3, 7, 14, 30],
    reviewTypes: [],
  };
}

/** An empty progress snapshot. */
export function makeProgress(): Progress {
  return emptyProgress();
}

/** Mark a lab solved. */
export function solve(progress: Progress, labId: string, extra: Partial<Progress['labs'][string]> = {}): Progress {
  const base = {
    status: 'solved' as const,
    attempts: 1,
    hints: 0,
    time: 600,
    score: 80,
    bestScore: 80,
    startedAt: 1,
    solvedAt: 2,
    blindRevealed: false,
    reviewDone: false,
    notes: {
      hypothesis: '',
      observations: '',
      requests: '',
      payloads: '',
      endpoints: '',
      evidence: '',
    },
    log: [],
    hintLog: [],
  };
  progress.labs[labId] = { ...base, ...extra };
  return progress;
}
