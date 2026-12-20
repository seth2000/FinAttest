import { ArrowUpRight, BookOpen } from 'lucide-react';
import { BrandMark } from './icons';
import { SectionHeading } from './shared';
import type { Dataset } from '../core/types';

const DOC_LINKS = [
  {
    file: 'docs/PLAN.md',
    kicker: 'Plan v3',
    title: 'From a global platform to a staged, solo-feasible path',
  },
  {
    file: 'docs/DATA_GUIDE.md',
    kicker: 'Data guide',
    title: 'How the fixture pack, evidence grades and formulas work',
  },
  {
    file: 'docs/VALIDATION.md',
    kicker: 'Validation note',
    title: 'What was run, what passed, and what it does not prove',
  },
];

export function MethodSection({ data }: { data: Dataset }) {
  const { manifest } = data;
  const repo = manifest.repositoryUrl.replace(/\/$/, '');

  return (
    <>
      <section className="section method-section" id="method">
        <div className="container">
          <SectionHeading
            index="05"
            kicker="The boundary"
            title={
              <>
                Small on purpose. <em>Explicit about the edges.</em>
              </>
            }
            intro="A prototype earns trust by proving a narrow claim well. This one tests evidence, arithmetic and comparison — not data collection at scale."
          />

          <div className="method-grid">
            <article className="method-card method-card-evidenced">
              <div className="method-card-top">
                <span className="method-kicker">Evidenced in this repo</span>
                <span className="method-number">01</span>
              </div>
              <h3>What the prototype proves</h3>
              <ul>
                <li>
                  <strong>One issuer, one event.</strong> Four Meridian listing lines resolve to
                  one reporting event; a byte-identical filing copy is skipped, never counted as
                  extra evidence.
                </li>
                <li>
                  <strong>Rules that refuse.</strong> Kanso&apos;s operating-profit sources
                  disagree, so EBITDA is blocked. A bank returns <code>NOT_APPLICABLE</code>, not
                  a meaningless total.
                </li>
                <li>
                  <strong>Arithmetic with a trail.</strong> Versioned JSON formulas run through a
                  restricted parser, not <code>eval</code>, and each output points back to reported
                  facts and filing excerpts.
                </li>
                <li>
                  <strong>Point-in-time revisions.</strong> Cedar &amp; Finch&apos;s FY2025 EBITDA
                  moves from $941m to $957m after the rebate correction becomes known. Earlier
                  snapshots cannot see the revision.
                </li>
                <li>
                  <strong>Static by construction.</strong> Files in, static bundle out. No server,
                  database, login, crawler or AI extraction.
                </li>
              </ul>
            </article>

            <article className="method-card method-card-excluded">
              <div className="method-card-top">
                <span className="method-kicker">Deliberately excluded</span>
                <span className="method-number">02</span>
              </div>
              <h3>What it does not pretend to do</h3>
              <ul>
                <li>
                  <strong>Extraction at scale.</strong> No PDF parsing, OCR, XBRL ingestion,
                  translation or automatic label mapping. Excerpts are hand-authored synthetic
                  fixtures.
                </li>
                <li>
                  <strong>Normalisation beyond the slice.</strong> No FX translation, TTM or
                  calendarisation, full statements, notes, segments or peer statistics.
                </li>
                <li>
                  <strong>Every industry.</strong> Only the corporate/mining case and one
                  deliberate bank non-answer. Insurer, REIT and full IFRS 18 logic come later.
                </li>
                <li>
                  <strong>Statistical confidence.</strong> A/B/C evidence grades are explicit,
                  rule-based states. They are not calibrated probabilities of accuracy.
                </li>
                <li>
                  <strong>A commercial service.</strong> No accounts, review workflow, API, SLA,
                  billing or source-licensing sign-off.
                </li>
              </ul>
            </article>
          </div>

          <div className="method-links-wrap">
            <div className="method-links-head">
              <BookOpen size={17} aria-hidden="true" />
              <span>Go deeper</span>
            </div>
            <div className="method-links">
              {DOC_LINKS.map((link) => (
                <a
                  className="doc-link"
                  href={`${repo}/blob/main/${link.file}`}
                  target="_blank"
                  rel="noreferrer"
                  key={link.file}
                >
                  <span className="doc-link-copy">
                    <small>{link.kicker}</small>
                    <strong>{link.title}</strong>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <BrandMark size={28} />
            <strong>FinAttest</strong>
            <span>Evidence before comparison.</span>
          </div>
          <p className="footer-notice">{manifest.notice}</p>
          <div className="footer-meta">
            <span>
              Pack {manifest.version} · {manifest.releasedAt}
            </span>
            <a href={repo} target="_blank" rel="noreferrer">
              Source on GitHub
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
