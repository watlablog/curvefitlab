export type AxisKey = "x" | "y";

export type CellIssue = {
  column: AxisKey;
  level: "error" | "warning";
  message: string;
};

export type GridRowStatus = "empty" | "valid" | "invalid";

export type GridRow = {
  id: number;
  xRaw: string;
  yRaw: string;
  x: number | null;
  y: number | null;
  status: GridRowStatus;
  issues: CellIssue[];
};

export type RawGridRow = Pick<GridRow, "id" | "xRaw" | "yRaw">;

export type Point = {
  x: number;
  y: number;
  rowId?: number;
};

export type InvalidCell = {
  rowId: number;
  rowIndex: number;
  column: AxisKey;
  value: string;
  message: string;
};

export type ValidatedDataset = {
  rows: GridRow[];
  validPoints: Point[];
  ignoredRows: number;
  invalidCells: InvalidCell[];
  warnings: string[];
  xMin: number | null;
  xMax: number | null;
  yMin: number | null;
  yMax: number | null;
};

export type FitMetrics = {
  r2: number;
  rmse: number;
  mae: number;
  maxAbsResidual: number;
};

export type AxisLabels = {
  x: string;
  y: string;
};

export type FitParameter = {
  key: string;
  labelText: string;
  labelLatex: string;
  value: number;
};

export type ResidualRow = {
  x: number;
  yRaw: number;
  yFit: number;
  residual: number;
};

export type FitResult = {
  modelId: string;
  modelName: string;
  axisLabels: AxisLabels;
  params: FitParameter[];
  metrics: FitMetrics;
  residuals: ResidualRow[];
  equationText: string;
  equationLatex: string;
  fittedEquationText: string;
  fittedEquationLatex: string;
  fitWarnings: string[];
};

export type FitModel = {
  id: string;
  name: string;
  description: string;
  axisLabels: AxisLabels;
  equationText: string;
  equationLatex: string;
  parameterDefinitions: Array<{
    key: string;
    labelText: string;
    labelLatex: string;
  }>;
  defaultPointCount: number;
};

export type OutputRange = {
  start: number | null;
  end: number | null;
  step: number | null;
  isCustom: boolean;
};

export type CurvePoint = {
  x: number;
  y: number;
};

export type CopyTarget =
  | "curve-data"
  | "fit-table"
  | "parameters"
  | "equation"
  | "summary";

export type CopyFormat =
  | "spreadsheet"
  | "csv"
  | "text"
  | "markdown"
  | "python"
  | "latex";

export type WorkerRequest = {
  requestId: number;
  rows: RawGridRow[];
  selectedModelId: string;
  runFit: boolean;
};

export type WorkerResponse = {
  requestId: number;
  dataset: ValidatedDataset;
  fitResult: FitResult | null;
  fitError: string | null;
};
