import { Activity, Copy, Play, RotateCcw, Sigma } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MathBlock } from "./components/MathBlock";
import { PublicationGraph } from "./components/PublicationGraph";
import { SpreadsheetInput } from "./components/SpreadsheetInput";
import { createHundredThousandRows, createSampleRows } from "./data/sample";
import { FIT_MODELS, getFitModel } from "./fit/models";
import { autoOutputRange, generateCurvePoints, generatedPointCount } from "./fit/range";
import {
  copyFormatLabel,
  copyFormatOptions,
  copyTargetLabel,
  formatCopyPayload,
} from "./io/copyFormatters";
import type {
  CopyFormat,
  CopyTarget,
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

export default function App() {
  const [rawRows, setRawRows] = useState<RawGridRow[]>(() => createSampleRows());
  const [gridRows, setGridRows] = useState<GridRow[]>([]);
  const [dataset, setDataset] = useState<ValidatedDataset>(initialDataset);
  const [selectedModelId, setSelectedModelId] = useState("linear");
  const [fitResult, setFitResult] = useState<FitResult | null>(null);
  const [fitError, setFitError] = useState<string | null>(null);
  const [isComputing, setIsComputing] = useState(false);
  const [outputRange, setOutputRange] = useState<OutputRange>({
    start: null,
    end: null,
    step: null,
    isCustom: false,
  });
  const [copyTarget, setCopyTarget] = useState<CopyTarget>("curve-data");
  const [copyFormat, setCopyFormat] = useState<CopyFormat>("spreadsheet");
  const [copyStatus, setCopyStatus] = useState("");

  const workerRef = useRef<Worker | null>(null);
  const latestRequestRef = useRef(0);

  const selectedModel = useMemo(() => getFitModel(selectedModelId), [selectedModelId]);
  const curvePoints = useMemo(() => generateCurvePoints(outputRange, fitResult), [fitResult, outputRange]);
  const rangePointCount = useMemo(() => generatedPointCount(outputRange), [outputRange]);
  const graphError = dataset.invalidCells.length > 0 ? "Fix invalid cells before graphing." : fitError;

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
    if (dataset.validPoints.length === 0) return;
    if (outputRange.isCustom && outputRange.start !== null && outputRange.end !== null && outputRange.step !== null) return;
    setOutputRange(autoOutputRange(dataset.validPoints, selectedModel.defaultPointCount));
  }, [dataset.validPoints, outputRange.end, outputRange.isCustom, outputRange.start, outputRange.step, selectedModel.defaultPointCount]);

  useEffect(() => {
    const options = copyFormatOptions[copyTarget];
    if (!options.includes(copyFormat)) setCopyFormat(options[0]);
  }, [copyFormat, copyTarget]);

  function updateRange(key: keyof Pick<OutputRange, "start" | "end" | "step">, value: string) {
    setOutputRange((current) => ({
      ...current,
      [key]: value.trim() === "" ? null : Number(value),
      isCustom: true,
    }));
  }

  function resetAutoRange() {
    setOutputRange(autoOutputRange(dataset.validPoints, selectedModel.defaultPointCount));
  }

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
      <header className="app-header">
        <div>
          <h1>CurvefitLab</h1>
          <p>Engineering curve fitting in your browser.</p>
        </div>
        <div className="status-pill">
          <Activity size={16} />
          <span>{isComputing ? "Computing" : "Local only"}</span>
        </div>
      </header>

      <main className="workspace">
        <div className="left-column">
          <SpreadsheetInput
            rows={gridRows}
            rawRows={rawRows}
            onRowsChange={setRawRows}
            onLoadSample={() => setRawRows(createSampleRows())}
            onLoadLargeSample={() => setRawRows(createHundredThousandRows())}
            onClear={() => setRawRows([{ id: 1, xRaw: "", yRaw: "" }])}
          />
          <section className="panel controls-panel">
            <div className="panel-header">
              <div>
                <h2>Model</h2>
                <p>{selectedModel.description}</p>
              </div>
              <button type="button" className="primary-button" onClick={() => runCompute(true)}>
                <Play size={16} />
                <span>Fit</span>
              </button>
            </div>
            <div className="control-grid">
              <label>
                Model
                <select value={selectedModelId} onChange={(event) => setSelectedModelId(event.target.value)}>
                  {FIT_MODELS.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                start
                <input
                  value={outputRange.start ?? ""}
                  inputMode="decimal"
                  onChange={(event) => updateRange("start", event.target.value)}
                />
              </label>
              <label>
                end
                <input
                  value={outputRange.end ?? ""}
                  inputMode="decimal"
                  onChange={(event) => updateRange("end", event.target.value)}
                />
              </label>
              <label>
                step
                <input
                  value={outputRange.step ?? ""}
                  inputMode="decimal"
                  onChange={(event) => updateRange("step", event.target.value)}
                />
              </label>
              <button type="button" className="secondary-button" onClick={resetAutoRange}>
                <RotateCcw size={15} />
                Auto Range
              </button>
              <div className="range-count">{rangePointCount.toLocaleString()} curve points</div>
            </div>
            <MathBlock latex={selectedModel.equationLatex} compact />
          </section>
          <DatasetStatus dataset={dataset} isComputing={isComputing} />
        </div>

        <div className="right-column">
          <PublicationGraph
            points={dataset.invalidCells.length === 0 ? dataset.validPoints : []}
            fitCurve={dataset.invalidCells.length === 0 ? curvePoints : []}
            fitResult={fitResult}
            error={graphError}
          />

          <div className="right-bottom">
            <section className="panel result-panel">
              <div className="panel-header">
                <div>
                  <h2>Fit Result</h2>
                  <p>{fitResult ? fitResult.modelName : "No fitted model yet."}</p>
                </div>
                <Sigma size={18} />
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
                </>
              ) : (
                <div className="empty-state">Paste numeric data and run a fit.</div>
              )}
            </section>

            <section className="panel copy-panel">
              <div className="panel-header">
                <div>
                  <h2>Copy</h2>
                  <p>Spreadsheet, CSV, Markdown, Python, and LaTeX outputs.</p>
                </div>
                <button type="button" className="primary-button" onClick={copyPayload} disabled={!fitResult}>
                  <Copy size={16} />
                  <span>Copy</span>
                </button>
              </div>
              <Segmented
                label="Copy Target"
                value={copyTarget}
                options={Object.keys(copyFormatOptions) as CopyTarget[]}
                getLabel={copyTargetLabel}
                onChange={setCopyTarget}
              />
              <Segmented
                label="Copy Format"
                value={copyFormat}
                options={copyFormatOptions[copyTarget]}
                getLabel={copyFormatLabel}
                onChange={setCopyFormat}
              />
              <div className="copy-status">{copyStatus || " "}</div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

function DatasetStatus({ dataset, isComputing }: { dataset: ValidatedDataset; isComputing: boolean }) {
  return (
    <section className="panel stats-panel">
      <div className="stat-row">
        <div>
          <span>valid rows</span>
          <strong>{dataset.validPoints.length.toLocaleString()}</strong>
        </div>
        <div>
          <span>ignored rows</span>
          <strong>{dataset.ignoredRows.toLocaleString()}</strong>
        </div>
        <div>
          <span>invalid cells</span>
          <strong>{dataset.invalidCells.length.toLocaleString()}</strong>
        </div>
        <div>
          <span>state</span>
          <strong>{isComputing ? "updating" : "ready"}</strong>
        </div>
      </div>
      {dataset.invalidCells.length > 0 ? (
        <div className="error-line">
          {dataset.invalidCells[0].message} Row {dataset.invalidCells[0].rowIndex + 1},{" "}
          {dataset.invalidCells[0].column}.
        </div>
      ) : null}
      {dataset.warnings.slice(0, 3).map((warning) => (
        <div key={warning} className="warning-line">
          {warning}
        </div>
      ))}
    </section>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  getLabel,
  onChange,
}: {
  label: string;
  value: T;
  options: T[];
  getLabel: (value: T) => string;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented-group">
      <span>{label}</span>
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
