import { ArrowDown, ArrowUpRight, Clock3 } from 'lucide-react';
import { formatDateShort } from '../core/format';
import type { CompiledView, Dataset } from '../core/types';

export function Hero({
  data,
  view,
  metricId,
}: {
  data: Dataset;
  view: CompiledView;
  metricId: string;
}) {
  const { manifest } = data;
  const [firstLine, ...restLines] = manifest.title.split(',');
  const secondLine = restLines.join(',').trim();
  const metric = view.companies[0]?.derived[metricId];
  const usable = view.stats.usableByMetric[metricId] ?? 0;
  const factLabel = `${view.stats.factsKnown} fact${view.stats.factsKnown === 1 ? '' : 's'}`;

  return (
    <section className="hero" id="top">
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="container hero-inner">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            {manifest.eyebrow}
          </div>
          <h1>
            {firstLine},
            {secondLine && (
              <>
                <br />
                <em>{secondLine}</em>
              </>
            )}
          </h1>
          <p className="hero-description">{manifest.description}</p>
          <div className="hero-actions">
            <a className="button button-primary" href="#decision">
              Explore the evidence
              <ArrowDown size={16} aria-hidden="true" />
            </a>
            <a className="text-link" href="#method">
              Read the limits
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
          <p className="hero-notice">{manifest.notice}</p>
        </div>

        <aside className="case-file" aria-label="This data pack at a glance">
          <div className="case-file-top">
            <span>Case file / 001</span>
            <span className="synthetic-stamp">Synthetic data</span>
          </div>
          <div className="case-file-main">
            <div className="case-file-number">
              <span className="number-strong">{String(usable).padStart(2, '0')}</span>
              <span className="number-total"> / {String(view.stats.companies).padStart(2, '0')}</span>
            </div>
            <p className="case-file-caption">
              issuer groups have a usable {metric?.shortName ?? 'value'} in this snapshot.
            </p>
          </div>
          <dl className="case-file-ledger">
            <div>
              <dt>Unique filings</dt>
              <dd>{String(view.stats.activeFilings).padStart(2, '0')}</dd>
            </div>
            <div>
              <dt>Facts with evidence</dt>
              <dd>{String(view.stats.factsKnown).padStart(2, '0')}</dd>
            </div>
            <div>
              <dt>Conflicts flagged</dt>
              <dd>{String(view.stats.conflictedFacts).padStart(2, '0')}</dd>
            </div>
          </dl>
          <div className="case-file-foot">
            <span>
              <Clock3 size={14} aria-hidden="true" />
              Snapshot as known at {formatDateShort(view.asOf)}
            </span>
            <span>{factLabel}</span>
          </div>
          <div className="case-file-cut" aria-hidden="true" />
        </aside>
      </div>

      <div className="container signal-strip" aria-label="Prototype rules">
        <div className="signal-item">
          <span className="signal-index">01</span>
          <div>
            <strong>Events, not tickers</strong>
            <span>One group is counted once</span>
          </div>
        </div>
        <div className="signal-item">
          <span className="signal-index">02</span>
          <div>
            <strong>A conflict blocks the sum</strong>
            <span>Disagreement never averages away</span>
          </div>
        </div>
        <div className="signal-item">
          <span className="signal-index">03</span>
          <div>
            <strong>Static files, no backend</strong>
            <span>Every fact lives in a versioned file</span>
          </div>
        </div>
      </div>
    </section>
  );
}
