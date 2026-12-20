import zhOverlay from '../../data/locales/zh-CN.json';
import type {
  Company,
  Dataset,
  Filing,
  FormulaDef,
  Locale,
  Manifest,
  ManifestPreset,
  ReportingEvent,
  TaxonomyItem,
  ValidationRule,
} from '../core/types';

interface TextOverride {
  label?: string;
  shortLabel?: string;
  name?: string;
  shortName?: string;
  description?: string;
  definition?: string;
  hq?: string;
  summary?: string;
  contextNote?: string;
  title?: string;
  eyebrow?: string;
  notice?: string;
  changeNote?: string;
}

const zh = zhOverlay as unknown as {
  manifest: TextOverride;
  presets: Record<string, TextOverride>;
  companies: Record<string, TextOverride>;
  events: Record<string, TextOverride>;
  taxonomy: Record<string, TextOverride>;
  filings: Record<string, TextOverride>;
  formulas: Record<string, TextOverride>;
  rules: Record<string, TextOverride>;
  facts: Record<string, TextOverride>;
};

function pick(locale: Locale, translated: string | undefined, fallback: string): string {
  return locale === 'zh-CN' && translated ? translated : fallback;
}

export function localizeManifest(manifest: Manifest, locale: Locale): Manifest {
  if (locale === 'en') return manifest;
  return {
    ...manifest,
    eyebrow: pick(locale, zh.manifest.eyebrow, manifest.eyebrow),
    title: pick(locale, zh.manifest.title, manifest.title),
    description: pick(locale, zh.manifest.description, manifest.description),
    notice: pick(locale, zh.manifest.notice, manifest.notice),
  };
}

export function localizePreset(preset: ManifestPreset, locale: Locale): ManifestPreset {
  const translated = zh.presets[preset.id];
  return {
    ...preset,
    label: pick(locale, translated?.label, preset.label),
    shortLabel: pick(locale, translated?.shortLabel, preset.shortLabel),
    description: pick(locale, translated?.description, preset.description),
  };
}

export function localizePresets(presets: ManifestPreset[], locale: Locale): ManifestPreset[] {
  return presets.map((preset) => localizePreset(preset, locale));
}

export function localizeCompany(company: Company, locale: Locale): Company {
  const translated = zh.companies[company.id];
  return {
    ...company,
    hq: pick(locale, translated?.hq, company.hq),
    summary: pick(locale, translated?.summary, company.summary),
  };
}

export function localizeEvent(event: ReportingEvent, locale: Locale): ReportingEvent {
  const translated = zh.events[event.id];
  const year = /^FY(\d{4})$/.exec(event.period.label);
  return {
    ...event,
    period: {
      ...event.period,
      label: locale === 'zh-CN' && year ? `${year[1]} 财年` : event.period.label,
    },
    contextNote: pick(locale, translated?.contextNote, event.contextNote),
  };
}

export function localizeTaxonomyItem(item: TaxonomyItem, locale: Locale): TaxonomyItem {
  const translated = zh.taxonomy[item.id];
  return {
    ...item,
    label: pick(locale, translated?.label, item.label),
    definition: pick(locale, translated?.definition, item.definition),
  };
}

export function localizeFiling(filing: Filing, locale: Locale): Filing {
  const translated = zh.filings[filing.id];
  return {
    ...filing,
    title: pick(locale, translated?.title, filing.title),
  };
}

export function localizeFormula(formula: FormulaDef, locale: Locale): FormulaDef {
  const translated = zh.formulas[formula.id];
  return {
    ...formula,
    name: pick(locale, translated?.name, formula.name),
    shortName: pick(locale, translated?.shortName, formula.shortName),
    description: pick(locale, translated?.description, formula.description),
  };
}

export function localizeRule(rule: ValidationRule, locale: Locale): ValidationRule {
  const translated = zh.rules[rule.id];
  return {
    ...rule,
    name: pick(locale, translated?.name, rule.name),
    description: pick(locale, translated?.description, rule.description),
  };
}

export function localizeChangeNote(
  logicalId: string,
  fallback: string | null | undefined,
  locale: Locale,
): string | null {
  if (fallback == null) return null;
  return pick(locale, zh.facts[logicalId]?.changeNote, fallback);
}

/** Convenience view used by the UI; the calculation engine keeps using canonical data. */
export function localizedDataset(data: Dataset, locale: Locale): Dataset {
  return {
    manifest: localizeManifest(data.manifest, locale),
    taxonomy: data.taxonomy.map((item) => localizeTaxonomyItem(item, locale)),
    companies: data.companies.map((company) => localizeCompany(company, locale)),
    events: data.events.map((event) => localizeEvent(event, locale)),
    filings: data.filings.map((filing) => localizeFiling(filing, locale)),
    facts: data.facts,
    formulas: data.formulas.map((formula) => localizeFormula(formula, locale)),
    rules: data.rules.map((rule) => localizeRule(rule, locale)),
  };
}
