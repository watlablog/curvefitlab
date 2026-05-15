import { Activity, Copy, ExternalLink, Github, RotateCcw, SquareFunction } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type UIEvent,
} from "react";
import { MathBlock } from "./components/MathBlock";
import { ModelPickerDialog } from "./components/ModelPickerDialog";
import { PublicationGraph } from "./components/PublicationGraph";
import { SpreadsheetInput } from "./components/SpreadsheetInput";
import { createSampleRows } from "./data/sample";
import { FIT_MODELS, getFitModel } from "./fit/models";
import { autoOutputRange, generateCurvePoints, generatedPointCount } from "./fit/range";
import {
  copyFormatLabel,
  copyFormatOptions,
  copyTargetLabel,
  formatCopyPayload,
} from "./io/copyFormatters";
import type {
  AxisLabels,
  CopyFormat,
  CopyTarget,
  CurvePoint,
  FitResult,
  GridRow,
  OutputRange,
  RawGridRow,
  ValidatedDataset,
  WorkerResponse,
} from "./types";
import { formatMetric, formatNumber } from "./utils/format";

const initialDataset: ValidatedDataset = {
  rows: [],
  validPoints: [],
  ignoredRows: 0,
  invalidCells: [],
  warnings: [],
  xMin: null,
  xMax: null,
  yMin: null,
  yMax: null,
};

type RangeKey = "start" | "end" | "step";
type RangeDraft = Record<RangeKey, string>;
type RangeIssues = Partial<Record<RangeKey, string>>;

export default function App() {
  const [rawRows, setRawRows] = useState<RawGridRow[]>(() => createSampleRows());
  const [gridRows, setGridRows] = useState<GridRow[]>([]);
  const [dataset, setDataset] = useState<ValidatedDataset>(initialDataset);
  const [selectedModelId, setSelectedModelId] = useState("linear");
  const [isModelPickerOpen, setIsModelPickerOpen] = useState(false);
  const [fitResult, setFitResult] = useState<FitResult | null>(null);
  const [fitError, setFitError] = useState<string | null>(null);
  const [isComputing, setIsComputing] = useState(false);
  const [outputRange, setOutputRange] = useState<OutputRange>({
    start: null,
    end: null,
    step: null,
    isCustom: false,
  });
  const [rangeDraft, setRangeDraft] = useState<RangeDraft>({ start: "", end: "", step: "" });
  const [rangeIssues, setRangeIssues] = useState<RangeIssues>({});
  const [autoRangeEnabled, setAutoRangeEnabled] = useState(true);
  const [autoStepEnabled, setAutoStepEnabled] = useState(true);
  const [copyTarget, setCopyTarget] = useState<CopyTarget>("curve-data");
  const [copyFormat, setCopyFormat] = useState<CopyFormat>("spreadsheet");
  const [copyStatus, setCopyStatus] = useState("");

  const workerRef = useRef<Worker | null>(null);
  const latestRequestRef = useRef(0);

  const selectedModel = useMemo(() => getFitModel(selectedModelId), [selectedModelId]);
  const automaticOutputRange = useMemo(
    () => autoOutputRange(dataset.validPoints, selectedModel.defaultPointCount),
    [dataset.validPoints, selectedModel.defaultPointCount],
  );
  const rangeErrorMessage = useMemo(() => firstRangeIssue(rangeIssues), [rangeIssues]);
  const curvePoints = useMemo(
    () => (rangeErrorMessage ? [] : generateCurvePoints(outputRange, fitResult)),
    [fitResult, outputRange, rangeErrorMessage],
  );
  const rangePointCount = useMemo(
    () => (rangeErrorMessage ? 0 : generatedPointCount(outputRange)),
    [outputRange, rangeErrorMessage],
  );
  const graphError =
    dataset.invalidCells.length > 0 ? "Fix invalid cells before graphing." : rangeErrorMessage ?? fitError;

  const runCompute = useCallback(
    (runFit: boolean) => {
      const worker = workerRef.current;
      if (!worker) return;
      const requestId = latestRequestRef.current + 1;
      latestRequestRef.current = requestId;
      setIsComputing(true);
      worker.postMessage({
        requestId,
        rows: rawRows,
        selectedModelId,
        runFit,
      });
    },
    [rawRows, selectedModelId],
  );

  useEffect(() => {
    const worker = new Worker(new URL("./workers/compute.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      if (response.requestId !== latestRequestRef.current) return;
      setDataset(response.dataset);
      setGridRows(response.dataset.rows);
      setFitResult(response.fitResult);
      setFitError(response.fitError);
      setIsComputing(false);
    };
    return () => worker.terminate();
  }, []);

  useEffect(() => {
    const delay = rawRows.length > 50_000 ? 260 : 160;
    const timer = window.setTimeout(() => runCompute(true), delay);
    return () => window.clearTimeout(timer);
  }, [rawRows, runCompute]);

  useEffect(() => {
    const nextStart = autoRangeEnabled ? automaticOutputRange.start : outputRange.start ?? automaticOutputRange.start;
    const nextEnd = autoRangeEnabled ? automaticOutputRange.end : outputRange.end ?? automaticOutputRange.end;
    const nextAutomaticStep = automaticStepForRange(nextStart, nextEnd, selectedModel.defaultPointCount);
    const nextStep = autoStepEnabled ? nextAutomaticStep : outputRange.step ?? nextAutomaticStep;
    const nextRange: OutputRange = {
      start: nextStart,
      end: nextEnd,
      step: nextStep,
      isCustom: !(autoRangeEnabled && autoStepEnabled),
    };

    if (!sameOutputRange(outputRange, nextRange)) {
      setOutputRange(nextRange);
    }
    setRangeDraft((current) => ({
      start: autoRangeEnabled || current.start === "" ? formatRangeValue(nextStart) : current.start,
      end: autoRangeEnabled || current.end === "" ? formatRangeValue(nextEnd) : current.end,
      step: autoStepEnabled || current.step === "" ? formatRangeValue(nextStep) : current.step,
    }));
    setRangeIssues((current) => clearAutoRangeIssues(current, autoRangeEnabled, autoStepEnabled));
  }, [
    autoRangeEnabled,
    autoStepEnabled,
    automaticOutputRange.end,
    automaticOutputRange.start,
    outputRange,
    selectedModel.defaultPointCount,
  ]);

  useEffect(() => {
    const options = copyFormatOptions[copyTarget];
    if (!options.includes(copyFormat)) setCopyFormat(options[0]);
  }, [copyFormat, copyTarget]);

  function updateRangeDraft(key: RangeKey, value: string) {
    setRangeDraft((current) => ({ ...current, [key]: value }));
  }

  function commitRangeDraft(key: RangeKey) {
    const result = parseRangeDraft(rangeDraft);
    setRangeIssues(result.issues);
    if (Object.keys(result.issues).length > 0 || !result.range) return;
    const nextAutoRangeEnabled = key === "start" || key === "end" ? false : autoRangeEnabled;
    const nextAutoStepEnabled = key === "step" ? false : autoStepEnabled;

    setAutoRangeEnabled(nextAutoRangeEnabled);
    setAutoStepEnabled(nextAutoStepEnabled);
    setOutputRange({
      ...result.range,
      isCustom: !(nextAutoRangeEnabled && nextAutoStepEnabled),
    });
  }

  function resetAutoRange() {
    const nextStep = autoStepEnabled
      ? automaticStepForRange(automaticOutputRange.start, automaticOutputRange.end, selectedModel.defaultPointCount)
      : outputRange.step ?? automaticOutputRange.step;
    const nextRange: OutputRange = {
      start: automaticOutputRange.start,
      end: automaticOutputRange.end,
      step: nextStep,
      isCustom: !autoStepEnabled,
    };
    setAutoRangeEnabled(true);
    setOutputRange(nextRange);
    setRangeDraft((current) => ({
      ...current,
      start: formatRangeValue(nextRange.start),
      end: formatRangeValue(nextRange.end),
      step: autoStepEnabled ? formatRangeValue(nextRange.step) : current.step,
    }));
    setRangeIssues((current) => {
      const next = { ...current };
      delete next.start;
      delete next.end;
      if (autoStepEnabled) delete next.step;
      return next;
    });
  }

  function resetAutoStep() {
    const start = outputRange.start ?? automaticOutputRange.start;
    const end = outputRange.end ?? automaticOutputRange.end;
    const nextStep = automaticStepForRange(start, end, selectedModel.defaultPointCount);
    const nextRange: OutputRange = {
      ...outputRange,
      start,
      end,
      step: nextStep,
      isCustom: !autoRangeEnabled,
    };
    setAutoStepEnabled(true);
    setOutputRange(nextRange);
    setRangeDraft((current) => ({ ...current, step: formatRangeValue(nextStep) }));
    setRangeIssues((current) => {
      const next = { ...current };
      delete next.step;
      return next;
    });
  }

  const selectModel = useCallback((modelId: string) => {
    setSelectedModelId(modelId);
    setFitResult(null);
    setFitError(null);
  }, []);

  async function copyPayload() {
    if (!fitResult) return;
    const payload = formatCopyPayload(copyTarget, copyFormat, curvePoints, fitResult);
    try {
      await navigator.clipboard.writeText(payload);
      setCopyStatus(`Copied ${copyTargetLabel(copyTarget)} as ${copyFormatLabel(copyFormat)}.`);
    } catch {
      setCopyStatus("Clipboard copy failed.");
    }
    window.setTimeout(() => setCopyStatus(""), 2400);
  }

  return (
    <div className="app-shell">
      <header className="app-header" aria-labelledby="app-title">
        <div className="brand-wordmark">
          <div className="brand-title-row">
            <h1 id="app-title">CurvefitLab</h1>
            <span className="app-version" aria-label="Application version">
              v{__APP_VERSION__}
            </span>
          </div>
          <p>Engineering curve fitting in your browser.</p>
        </div>
        <div className="header-actions">
          <nav className="support-links" aria-label="Project support links">
            <span className="support-copy">Requests and bug reports are welcome here.</span>
            <a
              href="https://github.com/watlablog/curvefitlab"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub repository"
            >
              <Github size={15} aria-hidden="true" />
              <span>GitHub: watlablog</span>
            </a>
            <a
              href="https://x.com/watlablog/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="X profile"
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>@watlablog</span>
            </a>
          </nav>
          <div className="status-pill">
            <Activity size={16} />
            <span>{isComputing ? "Computing" : "Browser only"}</span>
          </div>
        </div>
      </header>

      <main className="workspace">
        <div className="left-column">
          <SpreadsheetInput
            rows={gridRows}
            rawRows={rawRows}
            axisLabels={selectedModel.axisLabels}
            onRowsChange={setRawRows}
            onLoadSample={() => setRawRows(createSampleRows(selectedModelId, Date.now()))}
            onClear={() => setRawRows([{ id: 1, xRaw: "", yRaw: "" }])}
          />
          <section className="panel controls-panel">
            <div className="panel-header">
              <div>
                <h2>Model</h2>
                <p>{selectedModel.description}</p>
              </div>
            </div>
            <div className="control-grid">
              <div className="model-field">
                <span>Model</span>
                <button type="button" className="model-trigger" onClick={() => setIsModelPickerOpen(true)}>
                  <SquareFunction size={15} />
                  <strong>{selectedModel.name}</strong>
                  <span>
                    {selectedModel.axisLabels.x} -&gt; {selectedModel.axisLabels.y}
                  </span>
                </button>
              </div>
              <MathBlock latex={selectedModel.equationLatex} fallbackText={selectedModel.equationText} compact />
              <label>
                {selectedModel.axisLabels.x} start
                <input
                  className={rangeIssues.start ? "range-input invalid" : "range-input"}
                  value={rangeDraft.start}
                  inputMode="decimal"
                  onChange={(event) => updateRangeDraft("start", event.target.value)}
                  onBlur={() => commitRangeDraft("start")}
                  onKeyDown={(event) => handleRangeKeyDown(event, () => commitRangeDraft("start"))}
                  title={rangeIssues.start}
                />
              </label>
              <label>
                {selectedModel.axisLabels.x} end
                <input
                  className={rangeIssues.end ? "range-input invalid" : "range-input"}
                  value={rangeDraft.end}
                  inputMode="decimal"
                  onChange={(event) => updateRangeDraft("end", event.target.value)}
                  onBlur={() => commitRangeDraft("end")}
                  onKeyDown={(event) => handleRangeKeyDown(event, () => commitRangeDraft("end"))}
                  title={rangeIssues.end}
                />
              </label>
              <label>
                {selectedModel.axisLabels.x} step
                <input
                  className={rangeIssues.step ? "range-input invalid" : "range-input"}
                  value={rangeDraft.step}
                  inputMode="decimal"
                  onChange={(event) => updateRangeDraft("step", event.target.value)}
                  onBlur={() => commitRangeDraft("step")}
                  onKeyDown={(event) => handleRangeKeyDown(event, () => commitRangeDraft("step"))}
                  title={rangeIssues.step}
                />
              </label>
              <button
                type="button"
                className={autoRangeEnabled ? "secondary-button active" : "secondary-button"}
                onClick={resetAutoRange}>
                <RotateCcw size={15} />
                Auto Range
              </button>
              <button
                type="button"
                className={autoStepEnabled ? "secondary-button active" : "secondary-button"}
                onClick={resetAutoStep}>
                <RotateCcw size={15} />
                Auto Step
              </button>
              <div className="range-count">{rangeErrorMessage ?? `${rangePointCount.toLocaleString()} curve points`}</div>
            </div>
          </section>
          <DatasetStatus dataset={dataset} />
        </div>

        <div className="right-column">
          <PublicationGraph
            points={dataset.invalidCells.length === 0 ? dataset.validPoints : []}
            fitCurve={dataset.invalidCells.length === 0 ? curvePoints : []}
            fitResult={fitResult}
            error={graphError}
            axisLabels={selectedModel.axisLabels}>
            <aside className="plot-fit-result">
              <div className="plot-fit-header">
                <div>
                  <h2>Fit Result</h2>
                  <p>{fitResult ? fitResult.modelName : "No fitted model yet."}</p>
                </div>
                <SquareFunction size={18} />
              </div>
              {fitError ? <div className="error-line">{fitError}</div> : null}
              {fitResult ? (
                <>
                  <div className="equation-stack">
                    <div className="equation-chip">{fitResult.equationText}</div>
                    <div className="equation-chip">{fitResult.fittedEquationText}</div>
                  </div>
                  <div className="metric-grid">
                    {fitResult.params.map((param) => (
                      <div key={param.key}>
                        <span>{param.labelText}</span>
                        <strong>{formatNumber(param.value)}</strong>
                      </div>
                    ))}
                    <div>
                      <span>R2</span>
                      <strong>{formatMetric(fitResult.metrics.r2)}</strong>
                    </div>
                    <div>
                      <span>RMSE</span>
                      <strong>{formatMetric(fitResult.metrics.rmse)}</strong>
                    </div>
                    <div>
                      <span>MAE</span>
                      <strong>{formatMetric(fitResult.metrics.mae)}</strong>
                    </div>
                  </div>
                  {fitResult.fitWarnings.map((warning) => (
                    <div key={warning} className="warning-line">
                      {warning}
                    </div>
                  ))}
                  <CurveDataTable points={curvePoints} axisLabels={selectedModel.axisLabels} />
                </>
              ) : (
                <div className="empty-state">Paste numeric data and run a fit.</div>
              )}
            </aside>
          </PublicationGraph>

          <section className="panel copy-panel">
            <div className="copy-row">
              <div className="copy-option-grid">
                <Segmented
                  label="Copy Target"
                  value={copyTarget}
                  options={Object.keys(copyFormatOptions) as CopyTarget[]}
                  getLabel={copyTargetLabel}
                  onChange={setCopyTarget}
                  hideLabel
                />
                <Segmented
                  label="Copy Format"
                  value={copyFormat}
                  options={copyFormatOptions[copyTarget]}
                  getLabel={copyFormatLabel}
                  onChange={setCopyFormat}
                  hideLabel
                />
              </div>
              <button type="button" className="primary-button" onClick={copyPayload} disabled={!fitResult}>
                <Copy size={16} />
                <span>Copy</span>
              </button>
            </div>
            {copyStatus ? <div className="copy-status">{copyStatus}</div> : null}
          </section>
        </div>
      </main>
      <ModelPickerDialog
        open={isModelPickerOpen}
        models={FIT_MODELS}
        selectedModelId={selectedModelId}
        onSelect={selectModel}
        onClose={() => setIsModelPickerOpen(false)}
      />
    </div>
  );
}

function parseRangeDraft(draft: RangeDraft): { range: OutputRange | null; issues: RangeIssues } {
  const issues: RangeIssues = {};
  const start = parseRangeNumber("start", draft.start, issues);
  const end = parseRangeNumber("end", draft.end, issues);
  const step = parseRangeNumber("step", draft.step, issues);

  if (step !== null && step <= 0) {
    issues.step = "Step must be greater than 0.";
  }
  if (start !== null && end !== null && start > end) {
    issues.start = "Start must be less than or equal to end.";
    issues.end = "End must be greater than or equal to start.";
  }

  if (Object.keys(issues).length > 0 || start === null || end === null || step === null) {
    return { range: null, issues };
  }

  return {
    range: {
      start,
      end,
      step,
      isCustom: true,
    },
    issues,
  };
}

function parseRangeNumber(key: RangeKey, value: string, issues: RangeIssues): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    issues[key] = `${rangeLabel(key)} is required.`;
    return null;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    issues[key] = `${rangeLabel(key)} must be numeric.`;
    return null;
  }
  return parsed;
}

function automaticStepForRange(start: number | null, end: number | null, defaultPointCount: number): number | null {
  if (start === null || end === null) return null;
  if (start === end) return 1;
  return (end - start) / Math.max(defaultPointCount - 1, 1);
}

function formatRangeValue(value: number | null): string {
  return value === null ? "" : String(value);
}

function sameOutputRange(left: OutputRange, right: OutputRange): boolean {
  return left.start === right.start && left.end === right.end && left.step === right.step && left.isCustom === right.isCustom;
}

function clearAutoRangeIssues(issues: RangeIssues, autoRangeEnabled: boolean, autoStepEnabled: boolean): RangeIssues {
  if (!autoRangeEnabled && !autoStepEnabled) return issues;
  const next = { ...issues };
  if (autoRangeEnabled) {
    delete next.start;
    delete next.end;
  }
  if (autoStepEnabled) delete next.step;
  return next;
}

function firstRangeIssue(issues: RangeIssues): string | null {
  return issues.start ?? issues.end ?? issues.step ?? null;
}

function rangeLabel(key: RangeKey): string {
  return key === "start" ? "Start" : key === "end" ? "End" : "Step";
}

function handleRangeKeyDown(event: KeyboardEvent<HTMLInputElement>, commit: () => void) {
  if (event.key === "Enter") {
    event.currentTarget.blur();
    commit();
  }
}

function DatasetStatus({ dataset }: { dataset: ValidatedDataset }) {
  const warnings = dataset.warnings.slice(0, 3);
  if (dataset.invalidCells.length === 0 && warnings.length === 0) return null;

  return (
    <section className="panel stats-panel">
      {dataset.invalidCells.length > 0 ? (
        <div className="error-line">
          {dataset.invalidCells[0].message} Row {dataset.invalidCells[0].rowIndex + 1},{" "}
          {dataset.invalidCells[0].column}.
        </div>
      ) : null}
      {warnings.map((warning) => (
        <div key={warning} className="warning-line">
          {warning}
        </div>
      ))}
    </section>
  );
}

const CURVE_TABLE_ROW_HEIGHT = 22;
const CURVE_TABLE_VISIBLE_ROWS = 12;

function CurveDataTable({ points, axisLabels }: { points: readonly CurvePoint[]; axisLabels: AxisLabels }) {
  const [scrollTop, setScrollTop] = useState(0);

  useEffect(() => {
    setScrollTop(0);
  }, [points]);

  const startIndex = Math.max(0, Math.floor(scrollTop / CURVE_TABLE_ROW_HEIGHT) - 2);
  const endIndex = Math.min(points.length, startIndex + CURVE_TABLE_VISIBLE_ROWS);
  const visiblePoints = points.slice(startIndex, endIndex);

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    setScrollTop(event.currentTarget.scrollTop);
  }

  function handleCopy(event: ClipboardEvent<HTMLDivElement>) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!event.currentTarget.contains(range.commonAncestorContainer)) return;

    const selectedIndices = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(".curve-table-row"))
      .filter((row) => range.intersectsNode(row))
      .map((row) => Number(row.dataset.index))
      .filter((index) => Number.isInteger(index) && index >= 0 && index < points.length)
      .sort((a, b) => a - b);

    if (selectedIndices.length === 0) return;

    const tsv = selectedIndices
      .map((index) => {
        const point = points[index];
        return `${formatNumber(point.x)}\t${formatNumber(point.y)}`;
      })
      .join("\n");

    event.clipboardData.setData("text/plain", tsv);
    event.preventDefault();
  }

  return (
    <div className="curve-table-section">
      <div className="curve-table-title">
        <span>Curve Data</span>
        <span>{points.length.toLocaleString()} points</span>
      </div>
      <div className="curve-table-shell" onCopy={handleCopy}>
        <div className="curve-table-head">
          <span>{axisLabels.x}</span>
          <span>{axisLabels.y} fit</span>
        </div>
        {points.length > 0 ? (
          <div className="curve-table-body" onScroll={handleScroll}>
            <div className="curve-table-spacer" style={{ height: points.length * CURVE_TABLE_ROW_HEIGHT }}>
              <div
                className="curve-table-rows"
                style={{ transform: `translateY(${startIndex * CURVE_TABLE_ROW_HEIGHT}px)` }}>
                {visiblePoints.map((point, offset) => (
                  <div
                    key={startIndex + offset}
                    data-index={startIndex + offset}
                    className="curve-table-row"
                    style={{ height: CURVE_TABLE_ROW_HEIGHT }}>
                    <span>{formatNumber(point.x)}</span>
                    <span>{formatNumber(point.y)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="curve-table-empty">No curve data.</div>
        )}
      </div>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  getLabel,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: T;
  options: T[];
  getLabel: (value: T) => string;
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  return (
    <div className="segmented-group" role="group" aria-label={label}>
      {hideLabel ? null : <span>{label}</span>}
      <div className="segmented">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className={option === value ? "active" : ""}
            onClick={() => onChange(option)}>
            {getLabel(option)}
          </button>
        ))}
      </div>
    </div>
  );
}
