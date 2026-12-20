import type { ReactNode } from 'react';
import { CheckTriangle } from './icons';
import type { EvidenceGrade, MetricResult } from '../core/types';

const GRADE_LABELS: Record<EvidenceGrade, string> = {
  A: 'Corroborated',
  B: 'Single source',
  C: 'Sources disagree',
};

export function EvidenceBadge({
  grade,
  label,
  compact = false,
}: {
  grade: EvidenceGrade | null;
  label?: string;
  compact?: boolean;
}) {
  if (!grade) return null;
  const caption = label ?? GRADE_LABELS[grade];
  return (
    <span
      className={`evidence-badge grade-${grade.toLowerCase()} ${compact ? 'is-compact' : ''}`}
      aria-label={`Evidence grade ${grade}: ${caption}`}
      title={`Evidence grade ${grade}: ${caption}`}
    >
      <span className="grade-letter">{grade}</span>
      {!compact && <span className="grade-label">{caption}</span>}
    </span>
  );
}

export function ProofMark({ size = 16 }: { size?: number }) {
  return (
    <span className="proof-mark" aria-hidden="true">
      <CheckTriangle size={size} />
    </span>
  );
}

export function SectionHeading({
  index,
  kicker,
  title,
  intro,
}: {
  index: string;
  kicker: string;
  title: ReactNode;
  intro: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div className="section-index">
        <span>{index}</span>
        <span className="section-index-line" />
        <span>{kicker}</span>
      </div>
      <div className="section-heading-copy">
        <h2>{title}</h2>
        <p>{intro}</p>
      </div>
    </div>
  );
}

export function statusWord(result: MetricResult): string {
  if (result.status === 'NOT_APPLICABLE') return 'Not applicable';
  if (result.status === 'BLOCKED') return 'Review required';
  return 'Not available';
}

const REASON_LABELS: Record<string, string> = {
  INPUT_CONFLICT: 'Sources disagree',
  TEMPLATE_NOT_APPLICABLE: 'Outside this template',
  EXPENSE_VIEW_NOT_APPLICABLE: 'Requires a by-function layout',
  VALIDATION_FAILED: 'Failed a validation gate',
  MISSING_INPUT: 'Inputs not reported',
  CURRENCY_MISMATCH: 'Currency mismatch',
  INCOMPATIBLE_UNITS: 'Units cannot be combined',
  ZERO_DENOMINATOR: 'Division by zero',
  FORMULA_ERROR: 'Formula error',
  FORMULA_CYCLE: 'Formula cycle',
  UNIT_MISMATCH: 'Output unit does not match the formula',
  NO_REPORTED_INPUT: 'No reported input',
};

export function reasonShort(result: MetricResult): string {
  const reason = result.reasons[0];
  return reason ? (REASON_LABELS[reason] ?? reason.replaceAll('_', ' ').toLowerCase()) : '';
}
