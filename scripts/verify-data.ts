import { dataset, validateDataset } from '../src/core/dataset';
import { comparePair, compileView } from '../src/core/engine';
import { formatMetricValue } from '../src/core/format';

function statusLabel(value: string): string {
  return value === 'OK' ? 'OK' : value.replaceAll('_', ' ');
}

console.log('FinAttest data verification');
console.log('===========================');
console.log(`Pack: ${dataset.manifest.name} v${dataset.manifest.version}`);
console.log('Scope: synthetic fixtures · static files · no server');
console.log('');

const errors = validateDataset(dataset);
if (errors.length > 0) {
  console.error(`Integrity: FAIL (${errors.length} error${errors.length === 1 ? '' : 's'})`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log('Integrity: PASS (0 errors)');
console.log('');

for (const preset of dataset.manifest.presets) {
  const view = compileView(dataset, preset.at);
  const { stats } = view;
  console.log(`${preset.label}`);
  console.log('-'.repeat(preset.label.length));
  console.log(
    `${stats.companies} issuer groups · ${stats.listings} listings · ${stats.activeFilings} active filings · ${stats.duplicatesSkipped} duplicate skipped · ${stats.factsKnown} facts known`,
  );
  console.log(
    `Evidence: A ${stats.corroboratedFacts} · B ${stats.singleSourceFacts} · C ${stats.conflictedFacts}`,
  );
  console.log('');
  console.log('  Issuer               EBITDA_STD       Grade  Evidence     Checks');
  for (const company of view.companies) {
    const metric = company.derived.EBITDA_STD;
    const value =
      metric.status === 'OK'
        ? formatMetricValue(metric.value!, metric.unit, metric.currency)
        : statusLabel(metric.status).toLowerCase();
    const checks = company.checks.map((check) => check.status).join(', ');
    console.log(
      `  ${company.company.shortName.padEnd(20)} ${value.padEnd(16)} ${(metric.grade ?? '—').padEnd(6)} ${(metric.status === 'OK' ? metric.evidenceStatus.toLowerCase() : '—').padEnd(12)} ${checks}`,
    );
  }
  console.log('');
}

const current = compileView(dataset, dataset.manifest.presets[0].at);
const pair = comparePair(dataset, current, 'GRP_MRDN', 'GRP_CFF', 'EBITDA_STD');
console.log('Comparability lens: Meridian vs Cedar & Finch — EBITDA_STD');
console.log(`Verdict: ${pair.verdict}`);
for (const flag of pair.flags) console.log(`  [${flag.severity}] ${flag.code}: ${flag.label}`);
console.log('');
console.log('Result: PASS');
