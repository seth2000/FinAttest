import { ArrowLeftRight, ChevronDown, Info } from 'lucide-react';
import { formatMetricValue } from '../core/format';
import { comparePair } from '../core/engine';
import type { CompiledView, Dataset, PairVerdict } from '../core/types';
import { SectionHeading, reasonShort, statusWord } from './shared';

const VERDICT_LABEL: Record<PairVerdict, string> = {
  ALIGNED: 'Aligned',
  CAUTION: 'Use with caution',
  BLOCKED: 'Not comparable yet',
};

const VERDICT_HEADLINE: Record<PairVerdict, string> = {
  ALIGNED: 'The tracked context lines up.',
  CAUTION: 'The numbers are usable. Their meaning is not identical.',
  BLOCKED: 'Do not rank these numbers.',
};

export function ComparabilitySection({
  data,
  view,
  metricId,
  leftId,
  rightId,
  onLeftChange,
  onRightChange,
  onSwap,
}: {
  data: Dataset;
  view: CompiledView;
  metricId: string;
  leftId: string;
  rightId: string;
  onLeftChange: (id: string) => void;
  onRightChange: (id: string) => void;
  onSwap: () => void;
}) {
  const pair = comparePair(data, view, leftId, rightId, metricId);
  const leftView = view.companies.find((item) => item.company.id === leftId)!;
  const rightView = view.companies.find((item) => item.company.id === rightId)!;
  const metricName = leftView.derived[metricId].name;
  const severityCounts = {
    blockers: pair.flags.filter((flag) => flag.severity === 'BLOCKER').length,
    cautions: pair.flags.filter((flag) => flag.severity === 'CAUTION').length,
  };

  return (
    <section className="section comparability-section" id="comparability">
      <div className="container">
        <SectionHeading
          index="02"
          kicker="The comparability lens"
          title={
            <>
              Accurate numbers can still be <em>the wrong comparison.</em>
            </>
          }
          intro="Put two issuers side by side and the prototype reports what sits between them: basis, leases, expense layout, period, revenue definition and evidence strength."
        />

        <div className="lens-board">
          <div className="lens-topbar">
            <div className="pair-selectors">
              <label className="pair-select">
                <span className="pair-select-label">Issuer A</span>
                <span className="select-shell">
                  <select
                    aria-label="Issuer A"
                    value={leftId}
                    onChange={(event) => onLeftChange(event.target.value)}
                  >
                    {view.companies.map((item) => (
                      <option key={item.company.id} value={item.company.id}>
                        {item.company.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </span>
              </label>
              <button
                type="button"
                className="swap-button"
                onClick={onSwap}
                aria-label="Swap the two issuers"
              >
                <ArrowLeftRight size={17} aria-hidden="true" />
              </button>
              <label className="pair-select">
                <span className="pair-select-label">Issuer B</span>
                <span className="select-shell">
                  <select
                    aria-label="Issuer B"
                    value={rightId}
                    onChange={(event) => onRightChange(event.target.value)}
                  >
                    {view.companies.map((item) => (
                      <option key={item.company.id} value={item.company.id}>
                        {item.company.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </span>
              </label>
            </div>
            <div className="lens-topic">
              <span>Question asked of both</span>
              <strong>{metricName}</strong>
              <small>v{leftView.derived[metricId].version}</small>
            </div>
          </div>

          <div className="lens-body">
            <div className={`lens-verdict tone-${pair.verdict.toLowerCase()}`}>
              <div className="verdict-topline">
                <span className="verdict-chip">{VERDICT_LABEL[pair.verdict]}</span>
                <span className="verdict-rule">Comparability report</span>
              </div>
              <h3>{VERDICT_HEADLINE[pair.verdict]}</h3>
              <p className="verdict-summary">{pair.summary}</p>

              <div className="lens-values">
                {[leftView, rightView].map((companyView, index) => {
                  const result = index === 0 ? pair.left : pair.right;
                  const side = index === 0 ? 'A' : 'B';
                  return (
                    <div className="lens-value" key={`${side}-${companyView.company.id}`}>
                      <span className="lens-value-side">{side}</span>
                      <span className="lens-value-company">{companyView.company.shortName}</span>
                      {result.status === 'OK' ? (
                        <>
                          <strong className="lens-value-number">
                            {formatMetricValue(result.value!, result.unit, result.currency)}
                          </strong>
                          <span className="lens-value-foot">
                            {result.unit === 'currency' ? `${result.currency} · native` : 'Percent'} ·
                            Evidence {result.grade}
                          </span>
                        </>
                      ) : (
                        <>
                          <strong className="lens-value-number is-status">
                            {statusWord(result)}
                          </strong>
                          <span className="lens-value-foot">
                            {reasonShort(result)}
                          </span>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lens-flags">
              <div className="lens-flags-head">
                <h3>What sits between them</h3>
                <span className="lens-flag-count">
                  {pair.flags.length === 0
                    ? 'No tracked differences'
                    : `${severityCounts.blockers} blocker${
                        severityCounts.blockers === 1 ? '' : 's'
                      } · ${severityCounts.cautions} caution${
                        severityCounts.cautions === 1 ? '' : 's'
                      }`}
                </span>
              </div>

              {pair.flags.length > 0 ? (
                <div className="flag-list">
                  {pair.flags.map((flag) => (
                    <div
                      className={`flag-row flag-${flag.severity.toLowerCase()}`}
                      key={flag.code}
                      data-testid={`flag-${flag.code}`}
                    >
                      <div className="flag-row-top">
                        <span className="flag-severity">
                          {flag.severity === 'BLOCKER' ? 'Blocks comparison' : 'Caution'}
                        </span>
                        <code>{flag.code}</code>
                      </div>
                      <strong>{flag.label}</strong>
                      <p>{flag.detail}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flags-empty">
                  <span className="flags-empty-mark" aria-hidden="true">
                    ✓
                  </span>
                  <div>
                    <strong>No tracked flags for this pair.</strong>
                    <p>
                      Same template family, accounting basis, period, presentation and evidence
                      posture on the dimensions this data pack records.
                    </p>
                  </div>
                </div>
              )}

              <p className="lens-note">
                <Info size={15} aria-hidden="true" />
                <span>
                  Flags describe reported context. They do not adjust either value. This report is
                  not investment advice.
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
