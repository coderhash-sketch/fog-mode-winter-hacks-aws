import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runBenchmark, renderReliabilityDiagramSvg } from './benchmark';

const numRuns = Number(process.argv[2] ?? 120);
const seed = process.argv[3] ?? 'fog-mode-bench-2026';

console.log(`Running Fog Mode benchmark: N=${numRuns}, seed=${seed}...`);
const report = runBenchmark({ numRuns, seed });

console.log('\n=== RESULTS (SYNTHETIC SIMULATOR) ===');
console.table(
  report.policies.map((p) => ({
    Policy: p.policyName,
    Brier: p.brierScore,
    ECE: p.ece,
    AUC: p.auc,
    'Missed%': `${(p.missedAlertRate * 100).toFixed(1)}%`,
    'False%': `${(p.falseAlertRate * 100).toFixed(1)}%`,
    'Alerts/J': p.alertsPerJourneyMean,
    'Lead(m)': p.leadTimeMeanMin,
    Flaps: p.flapCountMean,
  }))
);

console.log('\n' + report.disclaimer);

const outDir = resolve(process.cwd(), 'docs/17-benchmarks');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'latest-report.json'), JSON.stringify(report, null, 2));
writeFileSync(resolve(outDir, 'reliability-diagram.svg'), renderReliabilityDiagramSvg(report));
console.log(`\nSaved artifacts to ${outDir}`);
