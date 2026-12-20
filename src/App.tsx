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

export default function App() {
  const presets = dataset.manifest.presets;
  const [presetId, setPresetId] = useState(presets[0].id);
  const [metricId, setMetricId] = useState('EBITDA_STD');
  const [selectedCompanyId, setSelectedCompanyId] = useState('GRP_MRDN');
  const [leftId, setLeftId] = useState('GRP_MRDN');
  const [rightId, setRightId] = useState('GRP_CFF');

  const integrityErrors = useMemo(() => validateDataset(dataset), []);
  const preset = presets.find((candidate) => candidate.id === presetId) ?? presets[0];
  const view = useMemo(() => compileView(dataset, preset.at), [preset.at]);
  const isCurrentSnapshot = preset.at === dataset.manifest.defaultAsOf;

  if (integrityErrors.length > 0) {
    return (
      <main className="integrity-failure">
        <div className="container">
          <span className="eyebrow">FinAttest · data integrity failure</span>
          <h1>The data pack did not compile.</h1>
          <p>Fix these errors in the files under <code>data/</code>, then reload.</p>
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
