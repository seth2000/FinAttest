import { useState } from 'react';
import { Check, CircleAlert, FileText, Minus } from 'lucide-react';
import {
  formatDateShort,
  formatMillions,
  formatMetricValue,
  humanizeEnum,
} from '../core/format';
import type {
  CheckResult,
  CheckStatus,
  CompanyView,
  CompiledView,
  Dataset,
  FactResult,
  ObservationComparison,
} from '../core/types';
import { FormulaLine } from './FormulaLine';
import { EvidenceBadge, SectionHeading, reasonShort, statusWord } from './shared';

const CHECK_LABEL: Record<CheckStatus, string> = {
  PASSED: 'Passed',
  FAILED: 'Failed',
  NOT_RUN: 'Not run',
  NOT_APPLICABLE: 'Not applicable',
  BLOCKED: 'Blocked',
};

function CheckIcon({ status }: { status: CheckStatus }) {
  if (status === 'PASSED') return <Check size={16} aria-hidden="true" />;
  if (status === 'FAILED' || status === 'BLOCKED') {
    return <CircleAlert size={16} aria-hidden="true" />;
  }
  return <Minus size={16} aria-hidden="true" />;
}

function checkStatusText(check: CheckResult): string {
  if (check.status === 'NOT_RUN' && check.facts.length === 0) {
    return 'Not run — required facts are not in this snapshot.';
  }
  return check.detail;
}

function methodLabel(method: string): string {
  if (method === 'XBRL') return 'XBRL tag';
  if (method === 'PDF_TABLE') return 'PDF table';
  return 'Manual review';
}

function SourceCard({ comparison }: { comparison: ObservationComparison }) {
  const { observation, filing, agrees, isPrimary, deltaFromPrimaryPct } = comparison;
  const tone = isPrimary ? 'primary' : agrees ? 'corroborating' : 'conflict';
  const label = isPrimary
    ? 'Primary source'
    : agrees
      ? 'Second filing · agrees'
      : 'Second filing · disagrees';
  const decimals = Number.isInteger(observation.amount) ? 0 : 1;
  const reported = observation.amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: 1,
  });

  return (
    <div className={`source-card source-${tone}`}>
      <div className="source-card-top">
        <span className="source-role">{label}</span>
        <span className="synthetic-excerpt">Synthetic excerpt</span>
      </div>
      <h4>{filing.title}</h4>
      <p className="source-meta">
        {humanizeEnum(filing.kind)} · {humanizeEnum(filing.sourceTier)} · published{' '}
        {formatDateShort(filing.publishedAt)}
      </p>
      <div className="source-location">
        <span>
          p. {observation.page} · {observation.section}
        </span>
        <span>{methodLabel(observation.method)}</span>
      </div>
      <div className="source-reported">
        <span>{observation.label}</span>
        <strong>
          {reported} <small>{observation.currency} million</small>
        </strong>
      </div>
      <blockquote>“{observation.excerpt}”</blockquote>
      <div className="source-card-foot">
        <code>{filing.id}</code>
        {isPrimary ? (
          <span>Selected by the fact version</span>
        ) : (
          <span className={agrees ? 'delta-ok' : 'delta-bad'}>
            Δ {deltaFromPrimaryPct?.toFixed(2) ?? '0.00'}% vs primary ·{' '}
            {agrees ? 'within tolerance' : 'outside tolerance'}
          </span>
        )}
      </div>
    </div>
  );
}

function EvidenceFile({ fact }: { fact: FactResult }) {
  const { evidence } = fact;
  return (
    <div className="evidence-file">
      <div className="evidence-file-head">
        <div>
          <span className="mini-kicker">Evidence file</span>
          <h3>{fact.itemName}</h3>
        </div>
        <EvidenceBadge grade={evidence.grade} label={evidence.label} />
      </div>
      <p className="evidence-summary">
        {evidence.summary} Tolerance: {evidence.tolerancePct.toFixed(2)}%.
      </p>
      {evidence.status === 'CONFLICT' && (
        <div className="conflict-callout" role="note">
          <CircleAlert size={16} aria-hidden="true" />
          <span>
            This fact is excluded from every derived metric until the difference is resolved.
          </span>
        </div>
      )}
      <div className="source-stack">
        {evidence.observations.map((comparison) => (
          <SourceCard
            key={`${comparison.filing.id}-${comparison.observation.page}`}
            comparison={comparison}
          />
        ))}
      </div>
      <div className="revision-block">
        <span className="mini-kicker">Revision history</span>
        {fact.history.length > 1 ? (
          <div className="revision-list">
            {fact.history.map((revision) => (
              <div
                key={revision.version}
                className={`revision-row ${
                  revision.version === fact.version ? 'is-current' : ''
                }`}
              >
                <span className="revision-version">v{revision.version}</span>
                <div>
                  <strong>
                    Known from {formatDateShort(revision.knownFrom)}
                    {revision.version === fact.version ? ' · selected' : ''}
                  </strong>
                  <p>{revision.changeNote ?? 'Initial reported version.'}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="no-revisions">No other revision was known at this snapshot date.</p>
        )}
      </div>
    </div>
  );
}

function CompanyWorkPaper({
  data,
  company,
  metricId,
}: {
  data: Dataset;
  company: CompanyView;
  metricId: string;
}) {
  const { event, company: issuer, filings, facts, checks } = company;
  const metric = company.derived[metricId];
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  const conflictLeaf = metric.leaves.find((leaf) => leaf.evidence.status === 'CONFLICT');
  const preferredItem = conflictLeaf?.item ?? metric.leaves[0]?.item ?? facts[0]?.item ?? null;
  const effectiveItem =
    selectedItem && facts.some((fact) => fact.item === selectedItem)
      ? selectedItem
      : preferredItem;
  const selectedFact = facts.find((fact) => fact.item === effectiveItem) ?? null;
  const leafItems = new Set(metric.leaves.map((leaf) => leaf.item));

  return (
    <article className="workpaper" aria-label={`${issuer.name} working paper`}>
      <header className="paper-head">
        <div className="paper-head-copy">
          <span className="paper-kicker">Reporting event / {event.id}</span>
          <h3>{issuer.name}</h3>
          <p>{event.contextNote}</p>
          <div className="event-tags">
            <span>{humanizeEnum(event.template)} template</span>
            <span>{humanizeEnum(event.accountingBasis)}</span>
            <span>{humanizeEnum(event.expenseView)}</span>
            <span>{humanizeEnum(event.revenueBasis)}</span>
          </div>
        </div>
        <div className="paper-period">
          <span>Reporting period</span>
          <strong>{event.period.label}</strong>
          <small>
            {formatDateShort(event.period.start)} → {formatDateShort(event.period.end)}
          </small>
        </div>
      </header>

      <div className={`formula-panel metric-${metric.status.toLowerCase()}`}>
        <div className="formula-main">
          <div className="formula-copy">
            <div className="formula-kicker">
              Derived metric
              <span>{metric.metricId} · v{metric.version}</span>
            </div>
            <h3>{metric.name}</h3>
            <p>{metric.description}</p>
          </div>
          <div className="formula-readout">
            <span className="readout-kicker">
              {metric.status === 'OK' ? 'Calculated value' : 'Result'}
            </span>
            {metric.status === 'OK' ? (
              <strong className="readout-value">
                {formatMetricValue(metric.value!, metric.unit, metric.currency)}
              </strong>
            ) : (
              <strong className="readout-status">{statusWord(metric)}</strong>
            )}
            <p>
              {metric.status === 'OK'
                ? `${metric.message} Evidence grade ${metric.grade}.`
                : metric.message}
            </p>
            {metric.status !== 'OK' && (
              <span className="readout-reason">{reasonShort(metric)}</span>
            )}
          </div>
        </div>

        {metric.status !== 'NOT_APPLICABLE' && (
          <div className="formula-equation-wrap">
            <span className="equation-label">
              Formula <code>{metric.expression}</code>
            </span>
            <FormulaLine data={data} company={company} metric={metric} />
          </div>
        )}
      </div>

      <div className="paper-body">
        <div className="paper-column inputs-column">
          <div className="paper-column-head">
            <div>
              <span className="mini-kicker">Reported inputs</span>
              <h3>What went into the calculation</h3>
            </div>
            <span className="column-count">
              {facts.length} fact{facts.length === 1 ? '' : 's'}
            </span>
          </div>

          {facts.length > 0 ? (
            <div className="fact-table">
              <div className="fact-row fact-header" aria-hidden="true">
                <span>Standard item</span>
                <span>Normalised</span>
                <span>Evidence</span>
                <span />
              </div>
              {facts.map((fact) => (
                <button
                  key={fact.logicalId}
                  type="button"
                  className={`fact-row fact-button ${
                    selectedFact?.item === fact.item ? 'is-selected' : ''
                  }`}
                  onClick={() => setSelectedItem(fact.item)}
                  aria-pressed={selectedFact?.item === fact.item}
                  data-testid={`fact-row-${fact.item}`}
                >
                  <span className="fact-item">
                    <strong>
                      {leafItems.has(fact.item) && (
                        <span
                          className="fact-used-dot"
                          title="Used in the selected metric"
                          aria-label="Used in the selected metric"
                        />
                      )}
                      {fact.itemName}
                    </strong>
                    <small>
                      v{fact.version} · known {formatDateShort(fact.knownFrom)}
                    </small>
                  </span>
                  <span className="fact-amount">
                    {formatMillions(fact.amount, fact.currency)}
                  </span>
                  <EvidenceBadge grade={fact.evidence.grade} compact />
                  <span className="fact-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-inputs">
              <FileText size={22} aria-hidden="true" />
              <strong>No fact versions in this snapshot.</strong>
              <p>
                {event.template === 'BANK'
                  ? 'Corporate-template items are deliberately not mapped for this bank. The non-answer is the intended result.'
                  : 'Nothing was public by this date. Later filings are hidden so they cannot leak backwards.'}
              </p>
            </div>
          )}

          <div className="checks-block">
            <div className="mini-kicker">Validation gates</div>
            {checks.map((check) => (
              <div
                className={`check-row check-${check.status.toLowerCase()}`}
                key={check.rule.id}
                data-testid={`check-${check.rule.id}`}
              >
                <span className="check-icon">
                  <CheckIcon status={check.status} />
                </span>
                <div>
                  <div className="check-title">
                    <strong>{check.rule.name}</strong>
                    <span>{CHECK_LABEL[check.status]}</span>
                  </div>
                  <p>{checkStatusText(check)}</p>
                </div>
              </div>
            ))}
            <p className="checks-note">
              Any failed or blocked check stops every derived metric for the event. Missing inputs
              return a reason, not a zero.
            </p>
          </div>
        </div>

        <div className="paper-column evidence-column">
          {selectedFact ? (
            <EvidenceFile fact={selectedFact} />
          ) : (
            <div className="empty-evidence">
              <span className="mini-kicker">Evidence file</span>
              <FileText size={24} aria-hidden="true" />
              <strong>There is nothing to trace at this date.</strong>
              <p>
                No reported fact is available for this issuer and metric in the selected snapshot.
              </p>
            </div>
          )}
        </div>
      </div>

      <footer className="filing-rail">
        <div className="rail-block">
          <span className="mini-kicker">Listings · one issuer</span>
          <div className="listing-detail-row">
            {company.listings.map((listing) => (
              <span
                className={`listing-detail ${listing.primary ? 'is-primary' : ''}`}
                key={`${listing.exchangeCode}:${listing.ticker}`}
                title={`${listing.exchange} · trading currency ${listing.tradingCurrency}`}
              >
                <strong>
                  {listing.exchangeCode}:{listing.ticker}
                </strong>
                <small>{listing.tradingCurrency}</small>
                {listing.primary && <em>Primary</em>}
              </span>
            ))}
          </div>
        </div>
        <div className="rail-block rail-filings">
          <span className="mini-kicker">Filings known in this snapshot</span>
          {filings.length > 0 ? (
            <div className="filing-chip-row">
              {filings.map((filing) => (
                <span
                  key={filing.id}
                  className={`filing-chip ${
                    filing.corpus === 'DUPLICATE' ? 'is-duplicate' : ''
                  }`}
                  title={
                    filing.corpus === 'DUPLICATE'
                      ? `Byte-identical copy of ${filing.duplicateOf}; SHA-256 ${filing.contentHash}`
                      : `${filing.title} · SHA-256 ${filing.contentHash}`
                  }
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>
                    <strong>{humanizeEnum(filing.kind)}</strong>
                    <small>
                      {filing.corpus === 'DUPLICATE'
                        ? `Duplicate of ${filing.duplicateOf} · skipped`
                        : `${formatDateShort(filing.publishedAt)} · ${humanizeEnum(
                            filing.sourceTier,
                          )}`}
                    </small>
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="no-filings">No filing was public in this snapshot.</p>
          )}
        </div>
      </footer>
    </article>
  );
}

export function WorkingPaper({
  data,
  view,
  metricId,
  companyId,
  onCompanyChange,
}: {
  data: Dataset;
  view: CompiledView;
  metricId: string;
  companyId: string;
  onCompanyChange: (companyId: string) => void;
}) {
  const company = view.companies.find((item) => item.company.id === companyId) ?? view.companies[0];

  return (
    <section className="section working-paper-section" id="working-paper">
      <div className="container">
        <SectionHeading
          index="03"
          kicker="The working paper"
          title={
            <>
              Show the arithmetic. <em>Then show the evidence.</em>
            </>
          }
          intro="Every derived value resolves to reported facts, formula inputs, validation gates and filing excerpts. A single conflict cannot hide inside a clean-looking total."
        />

        <div className="workpaper-tabs" role="tablist" aria-label="Choose an issuer to inspect">
          {view.companies.map((item) => {
            const result = item.derived[metricId];
            return (
              <button
                key={item.company.id}
                type="button"
                role="tab"
                aria-selected={item.company.id === company.company.id}
                className={`workpaper-tab ${
                  item.company.id === company.company.id ? 'is-active' : ''
                }`}
                onClick={() => onCompanyChange(item.company.id)}
                data-testid={`workpaper-tab-${item.company.id}`}
              >
                <span className="tab-name">{item.company.shortName}</span>
                <span className={`tab-status status-${result.status.toLowerCase()}`}>
                  {result.status === 'OK'
                    ? formatMetricValue(result.value!, result.unit, result.currency)
                    : statusWord(result)}
                </span>
              </button>
            );
          })}
        </div>

        <CompanyWorkPaper
          key={`${company.company.id}-${view.asOf}-${metricId}`}
          data={data}
          company={company}
          metricId={metricId}
        />
      </div>
    </section>
  );
}
