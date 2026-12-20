import { describe, expect, it } from 'vitest';
import { dataset } from '../../core/dataset';
import { comparePair, compileView, evaluateDraftFormula } from '../../core/engine';
import { formatMillionUnit } from '../../core/format';
import { localizeFormula, localizePreset } from '../data';
import {
  enMessages,
  localizeFormulaError,
  translate,
  zhMessages,
} from '../messages';
import { storyCopy } from '../story';

const currentAt = dataset.manifest.presets.find((preset) => preset.id === 'current')!.at;

describe('bilingual message dictionary', () => {
  it('has the same keys in English and Chinese and no unresolved placeholders', () => {
    expect(Object.keys(zhMessages).sort()).toEqual(Object.keys(enMessages).sort());
    for (const locale of ['en', 'zh-CN'] as const) {
      for (const key of Object.keys(enMessages) as (keyof typeof enMessages)[]) {
        expect(translate(locale, key), `${locale}:${key}`).not.toBe('');
      }
    }
    expect(translate('zh-CN', 'lens.blockerOne', { count: 2 })).toBe('阻断项 2');
    expect(translate('zh-CN', 'hero.usableCaption', { metric: 'EBITDA' })).toBe(
      '本快照中有可用 EBITDA 的发行人组。',
    );
  });

  it('localizes manifests, presets, formulas and parsed formula errors', () => {
    expect(localizePreset(dataset.manifest.presets[0], 'zh-CN').label).toContain('当前');
    expect(localizeFormula(dataset.formulas[0], 'zh-CN').name).toBe('标准化 EBITDA');
    expect(formatMillionUnit('USD', 'zh-CN')).toBe('百万美元');
    expect(formatMillionUnit('JPY', 'zh-CN')).toBe('百万日元');
    expect(formatMillionUnit('USD', 'en')).toBe('USD million');
    expect(localizeFormulaError('Formula error at character 21: The formula ends before an operand.', 'zh-CN')).toContain(
      '第 21 个字符',
    );
    expect(
      localizeFormulaError(
        'Unknown identifier "MAGIC". Use an item from the data dictionary or a saved metric.',
        'zh-CN',
      ),
    ).toContain('MAGIC');
  });
});

describe('project story copy', () => {
  it('keeps matching bilingual structures and the same evidence gates', () => {
    const enStory = storyCopy.en;
    const zhStory = storyCopy['zh-CN'];
    expect(zhStory.hero.titleEm).toBe('把推理过程摆出来。');
    expect(zhStory.principles).toHaveLength(enStory.principles.length);
    expect(zhStory.why.problems).toHaveLength(enStory.why.problems.length);
    expect(zhStory.now.capabilities).toHaveLength(enStory.now.capabilities.length);
    expect(zhStory.now.limits).toHaveLength(enStory.now.limits.length);
    expect(zhStory.roadmap.phases.map((phase) => phase.code)).toEqual(
      enStory.roadmap.phases.map((phase) => phase.code),
    );
    expect(zhStory.roadmap.phases.map((phase) => phase.state)).toEqual(
      enStory.roadmap.phases.map((phase) => phase.state),
    );
    expect(zhStory.join.audiences).toHaveLength(enStory.join.audiences.length);
  });
});

describe('Chinese compiled view and comparability report', () => {
  it('localizes labels, evidence, gates, dispositions and messages', () => {
    const view = compileView(dataset, currentAt, 'zh-CN');
    expect(view.locale).toBe('zh-CN');
    const meridian = view.companies.find((company) => company.company.id === 'GRP_MRDN')!;
    const kanso = view.companies.find((company) => company.company.id === 'GRP_KNS')!;
    const bank = view.companies.find((company) => company.company.id === 'GRP_AURE')!;

    expect(meridian.derived.EBITDA_STD.name).toBe('标准化 EBITDA');
    expect(meridian.derived.EBITDA_STD.message).toContain('相互印证');
    expect(meridian.derived.EBITDA_STD.value).toBeCloseTo(972_000_000);
    expect(meridian.facts.find((fact) => fact.item === 'OPERATING_PROFIT')!.itemName).toBe(
      '营业利润',
    );
    expect(meridian.checks[0].rule.name).toBe('毛利恒等式');
    expect(meridian.checks[0].detail).toContain('通过');
    expect(meridian.checks[0].detail).toContain('差异');
    expect(meridian.checks[0].detail).toContain('百万');

    expect(kanso.derived.EBITDA_STD.status).toBe('BLOCKED');
    expect(kanso.derived.EBITDA_STD.message).toContain('营业利润的来源数值存在冲突');
    expect(kanso.derived.EBITDA_STD.message).not.toContain('Operating profit');
    expect(kanso.facts.find((fact) => fact.item === 'OPERATING_PROFIT')!.evidence.summary).toContain(
      '份有效申报相差',
    );

    expect(bank.derived.EBITDA_STD.status).toBe('NOT_APPLICABLE');
    expect(bank.derived.EBITDA_STD.message).toContain('本版本不为银行定义标准化 EBITDA');
  });

  it('localizes comparability flags, values and draft formula feedback', () => {
    const view = compileView(dataset, currentAt, 'zh-CN');
    const pair = comparePair(dataset, view, 'GRP_MRDN', 'GRP_CFF', 'EBITDA_STD');
    expect(pair.verdict).toBe('CAUTION');
    expect(pair.flags).toHaveLength(5);
    expect(pair.flags.map((flag) => flag.label)).toContain('会计基础不同');
    expect(pair.flags.find((flag) => flag.code === 'SINGLE_SOURCE_EVIDENCE')!.detail).toContain(
      '证据等级',
    );
    expect(pair.summary).toContain('5 项已记录差异');

    const draft = evaluateDraftFormula(dataset, view, {
      expression: 'REVENUE',
      unit: 'percent',
    });
    expect(draft.error).toBeNull();
    expect(draft.results[0].result.status).toBe('BLOCKED');
    expect(draft.results[0].result.reasons).toEqual(['UNIT_MISMATCH']);
    expect(draft.results[0].result.message).toContain('百分比输出');
    const unknown = evaluateDraftFormula(dataset, view, {
      expression: 'REVENUE + MAGIC',
      unit: 'currency',
    });
    expect(unknown.error).toContain('未知标识符“MAGIC”');
  });
});
