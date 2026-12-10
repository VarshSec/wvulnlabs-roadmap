/**
 * build-catalog.mjs
 * -----------------
 * Builds the runtime catalogue asset from the Phase 0 audit output.
 *
 * Input : catalog/app-audit.json   (produced by tools/audit-app.mjs, which boots
 *         the original application and captures its *effective* post-normalizeDB
 *         catalogue)
 * Output: public/catalog.json      (served statically in dev; the same shape is
 *         produced in D1 by scripts/seed-catalog.mjs in Phase C)
 *
 * The catalogue is read-only reference data. It carries no user information.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const auditPath = resolve(process.argv[2] ?? 'catalog/app-audit.json');
const outPath = resolve(process.argv[3] ?? 'public/catalog.json');

if (!existsSync(auditPath)) {
  console.error(`Missing ${auditPath}. Run: npm run audit:app`);
  process.exit(1);
}

const audit = JSON.parse(readFileSync(auditPath, 'utf8'));

const platforms = audit.effectivePlatforms ?? [];
const platformMeta = audit.effectivePlats ?? {};

const catalog = {
  _meta: {
    generatedAt: new Date().toISOString(),
    source: 'docs/originals/web-vuln-lab-os-SOLO(9).html',
    counts: {
      labs: audit.effectiveLabs?.length ?? 0,
      vulnerabilities: audit.effectiveVulns?.length ?? 0,
      platforms: platforms.length,
      categories: audit.effectiveCategories?.length ?? 0,
      variants: audit.effectiveVariants?.length ?? 0,
      techniques: audit.effectiveTechniques?.length ?? 0,
      chains: audit.effectiveChains?.length ?? 0,
      hunts: audit.effectiveHunts?.length ?? 0,
      huntStages: audit.effectiveHuntStages?.length ?? 0,
      assessments: audit.effectiveAssessments?.length ?? 0,
      bugHunterTargets: audit.effectiveBugHunter?.length ?? 0,
      workbenchResources: audit.effectiveWorkbench?.length ?? 0,
    },
  },
  labs: audit.effectiveLabs ?? [],
  vulnerabilities: audit.effectiveVulns ?? [],
  categories: audit.effectiveCategories ?? [],
  platforms,
  platformMeta,
  variants: audit.effectiveVariants ?? [],
  techniques: audit.effectiveTechniques ?? [],
  chains: audit.effectiveChains ?? [],
  hunts: audit.effectiveHunts ?? [],
  huntStages: audit.effectiveHuntStages ?? [],
  assessments: audit.effectiveAssessments ?? [],
  bugHunterTargets: audit.effectiveBugHunter ?? [],
  workbenchResources: audit.effectiveWorkbench ?? [],
  vulnCategory: audit.effectiveVulnCategory ?? {},
  vulnTech: audit.effectiveVulnTech ?? {},
  topicUrls: audit.effectiveTopicUrl ?? {},
  briefs: audit.effectiveBriefs ?? {},
  hints: audit.effectiveHints ?? {},
  methods: audit.effectiveMethods ?? {},
  masteryWeights: { concept: 15, guided: 15, practical: 30, blind: 25, explanation: 10, retention: 5 },
  reviewSteps: [3, 7, 14, 30],
  reviewTypes: audit.effectiveReviewTypes ?? [],
};

mkdirSync(resolve(outPath, '..'), { recursive: true });
writeFileSync(outPath, JSON.stringify(catalog));

const bytes = Buffer.byteLength(JSON.stringify(catalog));
console.log(
  `wrote ${outPath} — ${catalog._meta.counts.labs} labs, ` +
    `${catalog._meta.counts.vulnerabilities} vulnerabilities, ` +
    `${catalog._meta.counts.platforms} platforms (${(bytes / 1024).toFixed(0)} KB)`,
);
