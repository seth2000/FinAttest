export type Locale = 'en' | 'zh-CN';
export type AppPage = 'workbench' | 'about';

export type Template = 'CORPORATE' | 'MINING' | 'BANK';
export type AccountingBasis = 'IFRS' | 'USGAAP' | 'JGAAP';
export type PresentationStandard = 'IAS1' | 'IFRS18' | 'US_GAAP' | 'J_GAAP';
export type ExpenseView = 'BY_FUNCTION' | 'BY_NATURE';
export type RevenueBasis = 'GROSS_PRINCIPAL' | 'NET_AGENT';
export type LeaseModel = 'IFRS16' | 'ASC842' | 'OTHER';
export type FormulaUnit = 'currency' | 'percent';
export type SourceTier = 'STRUCTURED_XBRL' | 'DIGITAL_PDF' | 'HTML';
export type ObservationMethod = 'XBRL' | 'PDF_TABLE' | 'REVIEWED_MANUAL';
export type FilingKind =
  | 'ANNUAL_REPORT'
  | 'FORM_20F'
  | 'EXCHANGE_RELEASE'
  | 'ANNUAL_REPORT_REVISION'
  | 'PRELIMINARY_RELEASE';

export interface ManifestPreset {
  id: string;
  label: string;
  shortLabel: string;
  at: string;
  description: string;
}

export interface Manifest {
  name: string;
  version: string;
  releasedAt: string;
  synthetic: boolean;
  eyebrow: string;
  title: string;
  description: string;
  repositoryUrl: string;
  defaultAsOf: string;
  evidenceTolerancePct: number;
  notice: string;
  presets: ManifestPreset[];
}

export interface TaxonomyItem {
  id: string;
  label: string;
  statement: 'INCOME_STATEMENT';
  nature: 'FLOW';
  signConvention: 'POSITIVE_MAGNITUDE';
  definition: string;
  order: number;
}

export interface Listing {
  exchangeCode: string;
  exchange: string;
  ticker: string;
  tradingCurrency: string;
  primary: boolean;
}

export interface Company {
  id: string;
  name: string;
  shortName: string;
  hq: string;
  summary: string;
  listings: Listing[];
}

export interface ReportingPeriod {
  label: string;
  start: string;
  end: string;
  kind: 'FY';
}

export interface ReportingEvent {
  id: string;
  companyId: string;
  period: ReportingPeriod;
  scope: 'CONSOLIDATED';
  template: Template;
  accountingBasis: AccountingBasis;
  presentationStandard: PresentationStandard;
  presentationCurrency: string;
  expenseView: ExpenseView;
  revenueBasis: RevenueBasis;
  leaseModel: LeaseModel;
  contextNote: string;
}

export interface Filing {
  id: string;
  eventId: string;
  kind: FilingKind;
  title: string;
  publishedAt: string;
  sourceTier: SourceTier;
  language: string;
  contentHash: string;
  pageCount: number;
}

export interface Observation {
  filingId: string;
  amount: number;
  unit: 'MILLIONS';
  currency: string;
  label: string;
  excerpt: string;
  page: number;
  section: string;
  method: ObservationMethod;
}

export interface FactVersion {
  logicalId: string;
  item: string;
  version: number;
  knownFrom: string;
  primaryFilingId: string;
  changeNote?: string;
  observations: Observation[];
}

export interface FormulaDef {
  id: string;
  version: string;
  name: string;
  shortName: string;
  description: string;
  expression: string;
  unit: FormulaUnit;
  applicableTemplates: Template[];
  applicableExpenseViews?: ExpenseView[];
  tags: string[];
  order: number;
}

export interface ValidationRule {
  id: string;
  name: string;
  description: string;
  expression: string;
  tolerancePct: number;
  applicableTemplates: Template[];
}

export interface Dataset {
  manifest: Manifest;
  taxonomy: TaxonomyItem[];
  companies: Company[];
  events: ReportingEvent[];
  filings: Filing[];
  facts: FactVersion[];
  formulas: FormulaDef[];
  rules: ValidationRule[];
}

export interface ObservationComparison {
  observation: Observation;
  filing: Filing;
  normalizedValue: number;
  deltaFromPrimaryPct: number | null;
  agrees: boolean;
  isPrimary: boolean;
}

export type EvidenceStatus = 'CORROBORATED' | 'SINGLE_SOURCE' | 'CONFLICT';
export type EvidenceGrade = 'A' | 'B' | 'C';

export interface EvidenceResult {
  status: EvidenceStatus;
  grade: EvidenceGrade;
  label: string;
  summary: string;
  primaryFilingId: string;
  tolerancePct: number;
  spreadPct: number;
  observations: ObservationComparison[];
}

export interface FactResult {
  logicalId: string;
  item: string;
  itemName: string;
  definition: string;
  version: number;
  knownFrom: string;
  amount: number;
  normalizedValue: number;
  currency: string;
  unitLabel: string;
  changeNote: string | null;
  evidence: EvidenceResult;
  primary: ObservationComparison;
  corroborations: ObservationComparison[];
  history: FactVersion[];
}

export type CheckStatus = 'PASSED' | 'FAILED' | 'NOT_RUN' | 'NOT_APPLICABLE' | 'BLOCKED';

export interface CheckResult {
  rule: ValidationRule;
  status: CheckStatus;
  detail: string;
  difference: number | null;
  tolerance: number | null;
  facts: FactResult[];
}

export type MetricStatus = 'OK' | 'NOT_APPLICABLE' | 'BLOCKED' | 'MISSING';

export interface MetricResult {
  metricId: string;
  version: string;
  name: string;
  shortName: string;
  description: string;
  expression: string;
  unit: FormulaUnit;
  status: MetricStatus;
  value: number | null;
  currency: string | null;
  grade: EvidenceGrade | null;
  evidenceStatus: EvidenceStatus | 'UNAVAILABLE';
  message: string;
  reasons: string[];
  leaves: FactResult[];
  dependencies: string[];
}

export interface FilingResult extends Filing {
  corpus: 'ACTIVE' | 'DUPLICATE';
  duplicateOf: string | null;
}

export interface CompanyView {
  company: Company;
  event: ReportingEvent;
  listings: Listing[];
  filings: FilingResult[];
  facts: FactResult[];
  derived: Record<string, MetricResult>;
  checks: CheckResult[];
}

export interface SnapshotStats {
  companies: number;
  listings: number;
  totalFilings: number;
  knownFilings: number;
  activeFilings: number;
  duplicatesSkipped: number;
  reportingEvents: number;
  factsKnown: number;
  corroboratedFacts: number;
  singleSourceFacts: number;
  conflictedFacts: number;
  usableByMetric: Record<string, number>;
}

export interface CompiledView {
  asOf: string;
  locale: Locale;
  preset: ManifestPreset | null;
  tolerancePct: number;
  stats: SnapshotStats;
  companies: CompanyView[];
}

export type PairVerdict = 'ALIGNED' | 'CAUTION' | 'BLOCKED';

export interface PairFlag {
  code: string;
  label: string;
  detail: string;
  severity: 'CAUTION' | 'BLOCKER';
}

export interface PairComparison {
  leftCompanyId: string;
  rightCompanyId: string;
  metricId: string;
  verdict: PairVerdict;
  summary: string;
  flags: PairFlag[];
  left: MetricResult;
  right: MetricResult;
}

export interface DraftFormulaInput {
  name?: string;
  expression: string;
  unit: FormulaUnit;
}

export interface DraftCompanyResult {
  companyId: string;
  result: MetricResult;
}
