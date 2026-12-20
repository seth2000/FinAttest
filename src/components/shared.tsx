import type { ReactNode } from 'react';
import { CheckTriangle } from './icons';
import { useI18n } from '../i18n/I18nContext';
import { translate, type MessageKey } from '../i18n/messages';
import type { EvidenceGrade, Locale, MetricResult } from '../core/types';

const GRADE_KEYS: Record<EvidenceGrade, MessageKey> = {
  A: 'evidence.gradeA',
  B: 'evidence.gradeB',
  C: 'evidence.gradeC',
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
  const { t } = useI18n();
  if (!grade) return null;
  const caption = label ?? t(GRADE_KEYS[grade]);
  return (
    <span
      className={`evidence-badge grade-${grade.toLowerCase()} ${compact ? 'is-compact' : ''}`}
      aria-label={t('evidence.aria', { grade, label: caption })}
      title={t('evidence.aria', { grade, label: caption })}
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

export function RichTitle({ text }: { text: string }) {
  const [lead, emphasis] = text.split('|');
  const needsSpace =
    emphasis !== undefined &&
    /[A-Za-z0-9.,!?;:]$/.test(lead.trimEnd()) &&
    /^[A-Za-z0-9]/.test(emphasis.trimStart());
  return (
    <>
      {lead}
      {needsSpace ? ' ' : ''}
      {emphasis !== undefined && <em>{emphasis}</em>}
    </>
  );
}

export function statusWord(result: MetricResult, locale: Locale): string {
  if (result.status === 'NOT_APPLICABLE') return translate(locale, 'status.notApplicable');
  if (result.status === 'BLOCKED') return translate(locale, 'status.blocked');
  return translate(locale, 'status.missing');
}

export function reasonShort(result: MetricResult, locale: Locale): string {
  const reason = result.reasons[0];
  if (!reason) return '';
  const key = `reason.${reason}` as MessageKey;
  const label = translate(locale, key);
  return label === key ? reason.replaceAll('_', ' ').toLowerCase() : label;
}
