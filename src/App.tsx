import { useMemo, useState } from 'react';
import { dataset, validateDataset } from './core/dataset';
import { compileView } from './core/engine';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { CompareSection } from './components/CompareSection';
import { ComparabilitySection } from './components/ComparabilitySection';
import { WorkingPaper } from './components/WorkingPaper';
import { FormulaLab } from './components/FormulaLab';
import { MethodSection } from './components/MethodSection';
import { localizePresets } from './i18n/data';
import { useI18n } from './i18n/I18nContext';

export default function App() {
  const { locale, t } = useI18n();
  const presets = useMemo(() => localizePresets(dataset.manifest.presets, locale), [locale]);
  const [presetId, setPresetId] = useState(presets[0].id);
  const [metricId, setMetricId] = useState('EBITDA_STD');
  const [selectedCompanyId, setSelectedCompanyId] = useState('GRP_MRDN');
  const [leftId, setLeftId] = useState('GRP_MRDN');
  const [rightId, setRightId] = useState('GRP_CFF');

  const integrityErrors = useMemo(() => validateDataset(dataset), []);
  const preset = presets.find((candidate) => candidate.id === presetId) ?? presets[0];
  const view = useMemo(() => compileView(dataset, preset.at, locale), [preset.at, locale]);
  const isCurrentSnapshot = preset.at === dataset.manifest.defaultAsOf;

  if (integrityErrors.length > 0) {
    return (
      <main className="integrity-failure">
        <div className="container">
          <span className="eyebrow">{t('integrity.eyebrow')}</span>
          <h1>{t('integrity.title')}</h1>
          <p>
            {t('integrity.desc').split('data/')[0]}
            <code>data/</code>
            {t('integrity.desc').split('data/')[1]}
          </p>
          <ul>
            {integrityErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      </main>
    );
  }

  const openWorkingPaper = (companyId: string) => {
    setSelectedCompanyId(companyId);
    window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('working-paper')?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  };

  const changeLeft = (companyId: string) => {
    if (companyId === rightId) setRightId(leftId);
    setLeftId(companyId);
  };

  const changeRight = (companyId: string) => {
    if (companyId === leftId) setLeftId(rightId);
    setRightId(companyId);
  };

  return (
    <>
      <Header presets={presets} presetId={preset.id} onPresetChange={setPresetId} />
      <main>
        <Hero data={dataset} view={view} metricId={metricId} />
        <CompareSection
          data={dataset}
          view={view}
          metricId={metricId}
          onMetricChange={setMetricId}
          selectedCompanyId={selectedCompanyId}
          onOpenCompany={openWorkingPaper}
          isCurrentSnapshot={isCurrentSnapshot}
        />
        <ComparabilitySection
          data={dataset}
          view={view}
          metricId={metricId}
          leftId={leftId}
          rightId={rightId}
          onLeftChange={changeLeft}
          onRightChange={changeRight}
          onSwap={() => {
            setLeftId(rightId);
            setRightId(leftId);
          }}
        />
        <WorkingPaper
          data={dataset}
          view={view}
          metricId={metricId}
          companyId={selectedCompanyId}
          onCompanyChange={setSelectedCompanyId}
        />
        <FormulaLab data={dataset} view={view} />
        <MethodSection data={dataset} />
      </main>
    </>
  );
}
