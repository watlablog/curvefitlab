import type { CopyFormat, CopyTarget, CurvePoint, FitResult } from "../types";
import { formatMetric, formatNumber } from "../utils/format";

export const copyFormatOptions: Record<CopyTarget, CopyFormat[]> = {
  "curve-data": ["spreadsheet", "csv", "markdown", "python"],
  "fit-table": ["spreadsheet", "csv", "markdown", "python"],
  parameters: ["spreadsheet", "csv", "text", "markdown", "python", "latex"],
  equation: ["text", "markdown", "python", "latex"],
  summary: ["text", "markdown"],
};

export function copyTargetLabel(target: CopyTarget): string {
  return {
    "curve-data": "Curve Data",
    "fit-table": "Data + Fit + Residual",
    parameters: "Parameters",
    equation: "Equation",
    summary: "Summary",
  }[target];
}

export function copyFormatLabel(format: CopyFormat): string {
  return {
    spreadsheet: "Spreadsheet",
    csv: "CSV",
    text: "Text",
    markdown: "Markdown",
    python: "Python",
    latex: "LaTeX",
  }[format];
}

export function formatCopyPayload(target: CopyTarget, format: CopyFormat, curve: CurvePoint[], fit: FitResult): string {
  if (target === "curve-data") return formatCurveData(format, curve);
  if (target === "fit-table") return formatFitTable(format, fit);
  if (target === "parameters") return formatParameters(format, fit);
  if (target === "equation") return formatEquation(format, fit);
  return formatSummary(format, fit);
}

function formatCurveData(format: CopyFormat, curve: CurvePoint[]): string {
  const rows = curve.map((point) => [formatNumber(point.x), formatNumber(point.y)]);
  if (format === "csv") return [["x", "y_fit"], ...rows].map((row) => row.join(",")).join("\n");
  if (format === "markdown") return table(["x", "y_fit"], rows);
  if (format === "python") {
    return `curve_data = [\n${rows.map(([x, y]) => `    (${x}, ${y}),`).join("\n")}\n]`;
  }
  return [["x", "y_fit"], ...rows].map((row) => row.join("\t")).join("\n");
}

function formatFitTable(format: CopyFormat, fit: FitResult): string {
  const rows = fit.residuals.map((row) => [
    formatNumber(row.x),
    formatNumber(row.yRaw),
    formatNumber(row.yFit),
    formatNumber(row.residual),
  ]);
  if (format === "csv") return [["x", "y_raw", "y_fit", "residual"], ...rows].map((row) => row.join(",")).join("\n");
  if (format === "markdown") return table(["x", "y_raw", "y_fit", "residual"], rows);
  if (format === "python") {
    return `fit_table = [\n${fit.residuals
      .map(
        (row) =>
          `    {"x": ${formatNumber(row.x)}, "y_raw": ${formatNumber(row.yRaw)}, "y_fit": ${formatNumber(row.yFit)}, "residual": ${formatNumber(row.residual)}},`,
      )
      .join("\n")}\n]`;
  }
  return [["x", "y_raw", "y_fit", "residual"], ...rows].map((row) => row.join("\t")).join("\n");
}

function formatParameters(format: CopyFormat, fit: FitResult): string {
  const entries = [
    ["model", fit.modelName],
    ...fit.params.map((param) => [param.key, formatNumber(param.value)]),
    ["R2", formatMetric(fit.metrics.r2)],
    ["RMSE", formatMetric(fit.metrics.rmse)],
    ["MAE", formatMetric(fit.metrics.mae)],
  ];

  if (format === "csv") return [["name", "value"], ...entries].map((row) => row.join(",")).join("\n");
  if (format === "markdown") return table(["Parameter", "Value"], entries);
  if (format === "python") {
    return `params = {\n${entries
      .map(([key, value]) => `    "${key}": ${Number.isFinite(Number(value)) ? value : JSON.stringify(value)},`)
      .join("\n")}\n}`;
  }
  if (format === "latex") {
    const lines = [
      ...fit.params.map((param) => `${param.labelLatex} &= ${formatNumber(param.value)}`),
      `R^2 &= ${formatMetric(fit.metrics.r2)}`,
      `\\mathrm{RMSE} &= ${formatMetric(fit.metrics.rmse)}`,
      `\\mathrm{MAE} &= ${formatMetric(fit.metrics.mae)}`,
    ];
    return `\\begin{aligned}\n${lines.join(" \\\\\n")}\n\\end{aligned}`;
  }
  if (format === "text") {
    return `Model: ${fit.modelName}
Equation: ${fit.equationText}

Parameters:
${fit.params.map((param) => `${param.key} = ${formatNumber(param.value)}`).join("\n")}

Metrics:
R2 = ${formatMetric(fit.metrics.r2)}
RMSE = ${formatMetric(fit.metrics.rmse)}
MAE = ${formatMetric(fit.metrics.mae)}`;
  }
  return [["name", "value"], ...entries].map((row) => row.join("\t")).join("\n");
}

function formatEquation(format: CopyFormat, fit: FitResult): string {
  if (format === "latex") return fit.fittedEquationLatex;
  if (format === "markdown") return `$$\n${fit.fittedEquationLatex}\n$$`;
  if (format === "python") {
    const assigns = fit.params.map((param) => `${param.key} = ${formatNumber(param.value)}`).join("\n");
    return `import numpy as np\n\n${assigns}\n\ndef fit_func(x):\n    return ${pythonExpression(fit)}`;
  }
  return fit.fittedEquationText;
}

function formatSummary(format: CopyFormat, fit: FitResult): string {
  if (format === "markdown") {
    return `# CurvefitLab Result

## Model

${fit.modelName}

## General Equation

$$
${fit.equationLatex}
$$

## Fitted Equation

$$
${fit.fittedEquationLatex}
$$

## Parameters

${table(["Parameter", "Value"], fit.params.map((param) => [`$${param.labelLatex}$`, formatNumber(param.value)]))}

## Metrics

${table([
      "Metric",
      "Value",
    ], [
      ["R2", formatMetric(fit.metrics.r2)],
      ["RMSE", formatMetric(fit.metrics.rmse)],
      ["MAE", formatMetric(fit.metrics.mae)],
    ])}`;
  }

  return `Model: ${fit.modelName}

General Equation:
${fit.equationText}

Fitted Equation:
${fit.fittedEquationText}

Parameters:
${fit.params.map((param) => `${param.key} = ${formatNumber(param.value)}`).join("\n")}

Metrics:
R2 = ${formatMetric(fit.metrics.r2)}
RMSE = ${formatMetric(fit.metrics.rmse)}
MAE = ${formatMetric(fit.metrics.mae)}`;
}

function table(headers: string[], rows: string[][]): string {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

function pythonExpression(fit: FitResult): string {
  if (fit.modelId === "linear") return "a * x + b";
  if (fit.modelId === "poly2") return "a2 * x**2 + a1 * x + a0";
  if (fit.modelId === "poly3") return "a3 * x**3 + a2 * x**2 + a1 * x + a0";
  if (fit.modelId === "exp-decay") return "y0 + A * np.exp(-x / tau)";
  if (fit.modelId === "first-rise") return "y_inf - A * np.exp(-x / tau)";
  if (fit.modelId === "first-decay") return "y_inf + A * np.exp(-x / tau)";
  if (fit.modelId === "gaussian") return "y0 + A * np.exp(-((x - mu)**2) / (2 * sigma**2))";
  if (fit.modelId === "lorentzian") return "y0 + A / (1 + ((x - x0) / gamma)**2)";
  return "y0 + A * np.exp(-lambda * x) * np.sin(omega * x + phi)";
}
