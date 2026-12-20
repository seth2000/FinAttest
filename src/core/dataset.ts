import manifestJson from '../../data/manifest.json';
import taxonomyJson from '../../data/taxonomy.json';
import companiesJson from '../../data/companies.json';
import eventsJson from '../../data/events.json';
import filingsJson from '../../data/filings.json';
import factsJson from '../../data/facts.json';
import formulasJson from '../../data/formulas.json';
import rulesJson from '../../data/validation-rules.json';
import { collectIdentifiers, parseFormula, FormulaError } from './formula';
import type { Dataset, FactVersion, Filing, FormulaDef, Observation } from './types';

export const dataset = {
  manifest: manifestJson,
  taxonomy: taxonomyJson,
  companies: companiesJson,
  events: eventsJson,
  filings: filingsJson,
  facts: factsJson,
  formulas: formulasJson,
  rules: rulesJson,
} as unknown as Dataset;

export function eventIdFromLogicalId(logicalId: string): string {
  return logicalId.slice(0, logicalId.indexOf(':'));
}

/**
 * A document's bytes are only stored once per reporting event. The earliest
 * filing with a given (event, content hash) is canonical; later byte-identical
 * copies are marked as duplicates and cannot corroborate a fact.
 */
export function canonicalFilingIds(data: Dataset): Map<string, string> {
  const canonical = new Map<string, string>();
  const groups = new Map<string, Filing[]>();

  for (const filing of data.filings) {
    const key = `${filing.eventId}|${filing.contentHash}`;
    const members = groups.get(key) ?? [];
    members.push(filing);
    groups.set(key, members);
  }

  for (const members of groups.values()) {
    members.sort(
      (a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt) || a.id.localeCompare(b.id),
    );
    const original = members[0];
    for (const member of members) canonical.set(member.id, original.id);
  }

  return canonical;
}

function parseTime(value: string): number {
  return Date.parse(value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function primaryObservation(fact: FactVersion): Observation | undefined {
  return fact.observations.find((observation) => observation.filingId === fact.primaryFilingId);
}

/**
 * Checks the parts that would make a calculation silently wrong: dangling
 * references, duplicate evidence, broken revision chains, and unsafe formulas.
 */
export function validateDataset(data: Dataset): string[] {
  const errors: string[] = [];
  const fail = (message: string) => errors.push(message);

  const time = (value: string): number | null => {
    const parsed = parseTime(value);
    if (Number.isNaN(parsed)) {
      fail(`Invalid timestamp "${value}".`);
      return null;
    }
    return parsed;
  };

  if (!isNonEmptyText(data.manifest.name)) fail('Manifest is missing a name.');
  if (!Array.isArray(data.manifest.presets) || data.manifest.presets.length === 0) {
    fail('Manifest needs at least one point-in-time preset.');
  }
  const presetIds = new Set<string>();
  for (const preset of data.manifest.presets) {
    if (presetIds.has(preset.id)) fail(`Duplicate preset id "${preset.id}".`);
    presetIds.add(preset.id);
    time(preset.at);
  }
  time(data.manifest.defaultAsOf);
  if (
    !Number.isFinite(data.manifest.evidenceTolerancePct) ||
    data.manifest.evidenceTolerancePct < 0
  ) {
    fail('Evidence tolerance must be a non-negative number.');
  }

  const taxonomyIds = new Set<string>();
  for (const item of data.taxonomy) {
    if (taxonomyIds.has(item.id)) fail(`Duplicate taxonomy item "${item.id}".`);
    taxonomyIds.add(item.id);
    if (!isNonEmptyText(item.label) || !isNonEmptyText(item.definition)) {
      fail(`Taxonomy item "${item.id}" needs a label and definition.`);
    }
  }

  const companyIds = new Set<string>();
  for (const company of data.companies) {
    if (companyIds.has(company.id)) fail(`Duplicate company id "${company.id}".`);
    companyIds.add(company.id);
    if (!Array.isArray(company.listings) || company.listings.length === 0) {
      fail(`Company "${company.id}" needs at least one listing.`);
    }
    const primaryCount = company.listings.filter((listing) => listing.primary).length;
    if (primaryCount !== 1) {
      fail(`Company "${company.id}" must have exactly one primary listing (found ${primaryCount}).`);
    }
    const listingKeys = new Set<string>();
    for (const listing of company.listings) {
      const key = `${listing.exchangeCode}:${listing.ticker}`;
      if (listingKeys.has(key)) fail(`Company "${company.id}" repeats listing ${key}.`);
      listingKeys.add(key);
    }
  }

  const eventById = new Map(data.events.map((event) => [event.id, event]));
  for (const event of data.events) {
    if (!companyIds.has(event.companyId)) {
      fail(`Event "${event.id}" references unknown company "${event.companyId}".`);
    }
    const start = time(event.period.start);
    const end = time(event.period.end);
    if (start !== null && end !== null && end <= start) {
      fail(`Event "${event.id}" has a period end before its start.`);
    }
    if (!/^[A-Z]{3}$/.test(event.presentationCurrency)) {
      fail(`Event "${event.id}" has an invalid presentation currency.`);
    }
  }
  if (eventById.size !== data.events.length) {
    fail('Reporting event ids are not unique.');
  }
  for (const company of data.companies) {
    const eventCount = data.events.filter((event) => event.companyId === company.id).length;
    if (eventCount !== 1) {
      fail(
        `Company "${company.id}" needs exactly one reporting event in this validation release (found ${eventCount}).`,
      );
    }
  }

  const filingById = new Map(data.filings.map((filing) => [filing.id, filing]));
  if (filingById.size !== data.filings.length) {
    fail('Filing ids are not unique.');
  }
  for (const filing of data.filings) {
    const event = eventById.get(filing.eventId);
    if (!event) fail(`Filing "${filing.id}" references unknown event "${filing.eventId}".`);
    time(filing.publishedAt);
    if (!/^[a-f0-9]{64}$/.test(filing.contentHash)) {
      fail(`Filing "${filing.id}" needs a lowercase SHA-256 content hash.`);
    }
    if (!Number.isInteger(filing.pageCount) || filing.pageCount <= 0) {
      fail(`Filing "${filing.id}" needs a positive integer page count.`);
    }
    if (!isNonEmptyText(filing.title) || !isNonEmptyText(filing.language)) {
      fail(`Filing "${filing.id}" needs a title and language.`);
    }
  }

  const canonical = canonicalFilingIds(data);
  const factsByLogicalId = new Map<string, FactVersion[]>();
  for (const fact of data.facts) {
    const logicals = factsByLogicalId.get(fact.logicalId) ?? [];
    logicals.push(fact);
    factsByLogicalId.set(fact.logicalId, logicals);
  }

  for (const fact of data.facts) {
    const separator = fact.logicalId.indexOf(':');
    const eventId = separator >= 0 ? fact.logicalId.slice(0, separator) : '';
    const itemFromId = separator >= 0 ? fact.logicalId.slice(separator + 1) : '';
    const event = eventById.get(eventId);
    const label = `${fact.logicalId} v${fact.version}`;

    if (!event) fail(`Fact "${label}" has no reporting event.`);
    if (itemFromId !== fact.item) fail(`Fact "${label}" does not match its logical id item.`);
    if (!taxonomyIds.has(fact.item)) fail(`Fact "${label}" uses unknown item "${fact.item}".`);
    if (!Number.isInteger(fact.version) || fact.version < 1) {
      fail(`Fact "${label}" has an invalid version number.`);
    }
    const knownFrom = time(fact.knownFrom);
    if (!Array.isArray(fact.observations) || fact.observations.length === 0) {
      fail(`Fact "${label}" has no observations.`);
      continue;
    }
    if (!fact.observations.some((observation) => observation.filingId === fact.primaryFilingId)) {
      fail(`Fact "${label}" primary filing is not among its observations.`);
    }
    const observationFilings = fact.observations.map((observation) => observation.filingId);
    if (new Set(observationFilings).size !== observationFilings.length) {
      fail(`Fact "${label}" cites the same filing more than once as an observation.`);
    }

    for (const observation of fact.observations) {
      const filing = filingById.get(observation.filingId);
      const context = `${label} → ${observation.filingId}`;
      if (!filing) {
        fail(`${context}: unknown filing.`);
        continue;
      }
      if (filing.eventId !== eventId) {
        fail(`${context}: filing belongs to another reporting event.`);
      }
      if (canonical.get(filing.id) !== filing.id) {
        fail(`${context}: byte-identical duplicate cannot be independent evidence.`);
      }
      const published = time(filing.publishedAt);
      if (published !== null && knownFrom !== null && published > knownFrom) {
        fail(`${context}: filing was not public when the fact version became known.`);
      }
      if (event && observation.currency !== event.presentationCurrency) {
        fail(`${context}: observation currency differs from the event presentation currency.`);
      }
      if (observation.unit !== 'MILLIONS') fail(`${context}: only MILLIONS fixtures are supported.`);
      if (!Number.isFinite(observation.amount) || observation.amount < 0) {
        fail(`${context}: amount must be a non-negative finite number.`);
      }
      if (!Number.isInteger(observation.page) || observation.page < 1) {
        fail(`${context}: page must be a positive integer.`);
      }
      for (const field of ['label', 'excerpt', 'section'] as const) {
        if (!isNonEmptyText(observation[field])) fail(`${context}: missing ${field}.`);
      }
    }
  }

  for (const [logicalId, versions] of factsByLogicalId) {
    versions.sort((a, b) => a.version - b.version);
    let previousKnownFrom: number | null = null;
    let previousPrimaryAmount: number | null = null;

    versions.forEach((fact, index) => {
      const expectedVersion = index + 1;
      if (fact.version !== expectedVersion) {
        fail(`Fact "${logicalId}" versions must run 1..n without gaps.`);
      }
      const knownFrom = parseTime(fact.knownFrom);
      if (previousKnownFrom !== null && knownFrom <= previousKnownFrom) {
        fail(`Fact "${logicalId}" versions must become known in strictly increasing time order.`);
      }
      previousKnownFrom = knownFrom;
      if (fact.version > 1 && !isNonEmptyText(fact.changeNote)) {
        fail(`Fact "${logicalId}" v${fact.version} needs a change note.`);
      }
      const primary = primaryObservation(fact);
      if (primary) {
        if (previousPrimaryAmount !== null && primary.amount === previousPrimaryAmount) {
          fail(`Fact "${logicalId}" v${fact.version} repeats the previous primary amount.`);
        }
        previousPrimaryAmount = primary.amount;
      }
    });
  }

  const metricById = new Map<string, FormulaDef>();
  for (const formula of data.formulas) {
    if (metricById.has(formula.id)) fail(`Duplicate formula id "${formula.id}".`);
    metricById.set(formula.id, formula);
  }
  const allowedMetricIds = new Set([...taxonomyIds, ...metricById.keys()]);
  for (const formula of data.formulas) {
    if (!/^\d+\.\d+\.\d+$/.test(formula.version)) {
      fail(`Formula "${formula.id}" needs a semantic version such as 1.0.0.`);
    }
    if (!Array.isArray(formula.applicableTemplates) || formula.applicableTemplates.length === 0) {
      fail(`Formula "${formula.id}" needs at least one applicable template.`);
    }
    try {
      parseFormula(formula.expression);
      for (const identifier of collectIdentifiers(formula.expression)) {
        if (!allowedMetricIds.has(identifier)) {
          fail(`Formula "${formula.id}" references unknown identifier "${identifier}".`);
        }
      }
    } catch (error) {
      fail(`Formula "${formula.id}" is invalid: ${(error as Error).message}`);
    }
  }

  // Detect cycles between derived metrics before evaluation can recurse into one.
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string, path: string[]) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      fail(`Formula dependency cycle: ${[...path, id].join(' → ')}.`);
      return;
    }
    visiting.add(id);
    const formula = metricById.get(id);
    if (formula) {
      try {
        for (const identifier of collectIdentifiers(formula.expression)) {
          if (metricById.has(identifier)) visit(identifier, [...path, id]);
        }
      } catch {
        // The syntax error was already reported above.
      }
    }
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of metricById.keys()) visit(id, []);

  const ruleIds = new Set<string>();
  for (const rule of data.rules) {
    if (ruleIds.has(rule.id)) fail(`Duplicate validation rule id "${rule.id}".`);
    ruleIds.add(rule.id);
    if (!Number.isFinite(rule.tolerancePct) || rule.tolerancePct < 0) {
      fail(`Validation rule "${rule.id}" has an invalid tolerance.`);
    }
    try {
      parseFormula(rule.expression);
      for (const identifier of collectIdentifiers(rule.expression)) {
        if (!taxonomyIds.has(identifier)) {
          fail(`Validation rule "${rule.id}" references non-reported item "${identifier}".`);
        }
      }
    } catch (error) {
      const detail = error instanceof FormulaError ? error.detail : (error as Error).message;
      fail(`Validation rule "${rule.id}" is invalid: ${detail}.`);
    }
  }

  return errors;
}
