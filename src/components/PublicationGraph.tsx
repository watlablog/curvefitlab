import { Download, FileWarning } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { computePlotScale, formatTick, type PlotBounds, type PlotScale } from "../plot/plotScale";
import type { AxisLabels, CurvePoint, FitResult, Point } from "../types";
import { clamp, escapeHtml } from "../utils/format";

type GraphProps = {
  points: Point[];
  fitCurve: CurvePoint[];
  fitResult: FitResult | null;
  error: string | null;
  axisLabels: AxisLabels;
};

const GRAPH_WIDTH = 720;
const GRAPH_HEIGHT = 720;
const MARGIN = { left: 78, right: 56, top: 58, bottom: 68 };

export function PublicationGraph({ points, fitCurve, fitResult, error, axisLabels }: GraphProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 500, height: 500 });

  const targetTicks = size.width < 420 ? 5 : 6;
  const scale = useMemo(() => computePlotScale(points, fitCurve, targetTicks, targetTicks), [fitCurve, points, targetTicks]);
  const manySvgPoints = points.length > 50_000;
  const hasFit = fitCurve.length > 1;

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.max(entry.contentRect.width, 320);
      const side = clamp(width, 360, 500);
      setSize({ width: side, height: side });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    drawCanvas(canvasRef.current, size.width, size.height, points, fitCurve, scale.bounds);
  }, [fitCurve, points, scale.bounds, size.height, size.width]);

  function downloadSvg() {
    const svg = createPlotSvg(points, fitCurve, fitResult, axisLabels, GRAPH_WIDTH, GRAPH_HEIGHT);
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "curvefitlab-plot.svg";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="panel graph-panel">
      <div className="panel-header">
        <div>
          <h2>Plot</h2>
          <p>Canvas renderer with matplotlib-style axes.</p>
        </div>
        <button type="button" className="icon-button" onClick={downloadSvg} disabled={points.length === 0 || !!error}>
          <Download size={16} />
          <span>SVG</span>
        </button>
      </div>

      {manySvgPoints ? (
        <div className="warning-line">
          <FileWarning size={15} />
          SVG export will include {points.length.toLocaleString()} scatter points and may be large.
        </div>
      ) : null}

      <div ref={wrapRef} className="plot-frame">
        <canvas ref={canvasRef} width={size.width} height={size.height} />
        <svg className="plot-overlay" viewBox={`0 0 ${size.width} ${size.height}`} aria-label="Curve fit plot">
          <AxesOverlay width={size.width} height={size.height} scale={scale} hasFit={hasFit} axisLabels={axisLabels} />
        </svg>
        {points.length === 0 || error ? (
          <div className="plot-message">{error ?? "Paste numeric x-y data to draw the graph."}</div>
        ) : null}
      </div>
    </section>
  );
}

function AxesOverlay({
  width,
  height,
  scale,
  hasFit,
  axisLabels,
}: {
  width: number;
  height: number;
  scale: PlotScale;
  hasFit: boolean;
  axisLabels: AxisLabels;
}) {
  const tx = (x: number) => scaleX(x, width, scale.bounds);
  const ty = (y: number) => scaleY(y, height, scale.bounds);
  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = height - MARGIN.top - MARGIN.bottom;
  const legendX = MARGIN.left;
  const legendY = MARGIN.top - 24;

  return (
    <g className="plot-axis">
      <rect x={MARGIN.left} y={MARGIN.top} width={plotW} height={plotH} fill="none" stroke="#111" strokeWidth="1.2" />
      {scale.xTicks.map((tick) => {
        const x = tx(tick);
        return (
          <g key={`x-${tick}`}>
            <line x1={x} x2={x} y1={height - MARGIN.bottom} y2={height - MARGIN.bottom - 7} />
            <line x1={x} x2={x} y1={MARGIN.top} y2={MARGIN.top + 7} />
            <text x={x} y={height - MARGIN.bottom + 25} textAnchor="middle">
              {formatTick(tick, scale.xStep)}
            </text>
          </g>
        );
      })}
      {scale.yTicks.map((tick) => {
        const y = ty(tick);
        return (
          <g key={`y-${tick}`}>
            <line x1={MARGIN.left} x2={MARGIN.left + 7} y1={y} y2={y} />
            <line x1={width - MARGIN.right} x2={width - MARGIN.right - 7} y1={y} y2={y} />
            <text x={MARGIN.left - 12} y={y + 4} textAnchor="end">
              {formatTick(tick, scale.yStep)}
            </text>
          </g>
        );
      })}
      <text x={width / 2} y={height - 18} textAnchor="middle" className="axis-label">
        {axisLabels.x}
      </text>
      <text
        x={22}
        y={height / 2}
        textAnchor="middle"
        className="axis-label"
        transform={`rotate(-90 22 ${height / 2})`}>
        {axisLabels.y}
      </text>
      <g className="legend">
        <circle cx={legendX} cy={legendY} r="3.5" fill="#111" fillOpacity="0.56" />
        <text x={legendX + 13} y={legendY + 4}>
          data
        </text>
        {hasFit ? (
          <>
            <line
              x1={legendX + 63}
              x2={legendX + 100}
              y1={legendY}
              y2={legendY}
              stroke="#c52828"
              strokeWidth="2"
            />
            <text x={legendX + 110} y={legendY + 4}>
              fit
            </text>
          </>
        ) : null}
      </g>
    </g>
  );
}

function drawCanvas(
  canvas: HTMLCanvasElement | null,
  width: number,
  height: number,
  points: readonly Point[],
  fitCurve: readonly CurvePoint[],
  bounds: PlotBounds,
) {
  if (!canvas) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(MARGIN.left, MARGIN.top, width - MARGIN.left - MARGIN.right, height - MARGIN.top - MARGIN.bottom);
  ctx.clip();

  drawScatter(ctx, points, width, height, bounds);
  drawFitCurve(ctx, fitCurve, width, height, bounds);

  ctx.restore();
}

function drawScatter(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  width: number,
  height: number,
  bounds: PlotBounds,
) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
  if (points.length > 20_000) {
    const size = 1.2;
    for (const point of points) {
      ctx.fillRect(scaleX(point.x, width, bounds) - size / 2, scaleY(point.y, height, bounds) - size / 2, size, size);
    }
    return;
  }

  const radius = points.length > 4_000 ? 1.6 : 2.5;
  for (const point of points) {
    ctx.beginPath();
    ctx.arc(scaleX(point.x, width, bounds), scaleY(point.y, height, bounds), radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFitCurve(
  ctx: CanvasRenderingContext2D,
  fitCurve: readonly CurvePoint[],
  width: number,
  height: number,
  bounds: PlotBounds,
) {
  if (fitCurve.length <= 1) return;
  ctx.strokeStyle = "#c52828";
  ctx.lineWidth = 2;
  ctx.beginPath();
  fitCurve.forEach((point, index) => {
    const x = scaleX(point.x, width, bounds);
    const y = scaleY(point.y, height, bounds);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function scaleX(x: number, width: number, bounds: PlotBounds): number {
  return MARGIN.left + ((x - bounds.xMin) / (bounds.xMax - bounds.xMin || 1)) * (width - MARGIN.left - MARGIN.right);
}

function scaleY(y: number, height: number, bounds: PlotBounds): number {
  return MARGIN.top + (1 - (y - bounds.yMin) / (bounds.yMax - bounds.yMin || 1)) * (height - MARGIN.top - MARGIN.bottom);
}

function createPlotSvg(
  points: readonly Point[],
  fitCurve: readonly CurvePoint[],
  fitResult: FitResult | null,
  axisLabels: AxisLabels,
  width: number,
  height: number,
): string {
  const scale = computePlotScale(points, fitCurve, 6, 6);
  const bounds = scale.bounds;
  const pointRadius = points.length > 20_000 ? 1.1 : points.length > 4_000 ? 1.6 : 2.5;
  const tx = (x: number) => scaleX(x, width, bounds).toFixed(3);
  const ty = (y: number) => scaleY(y, height, bounds).toFixed(3);
  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = height - MARGIN.top - MARGIN.bottom;
  const clipId = "curvefitlab-plot-clip";
  const circles = points
    .map((point) => `<circle cx="${tx(point.x)}" cy="${ty(point.y)}" r="${pointRadius}" fill="#111" fill-opacity="0.56"/>`)
    .join("");
  const fitLine =
    fitCurve.length > 1
      ? `<polyline points="${fitCurve.map((point) => `${tx(point.x)},${ty(point.y)}`).join(" ")}" fill="none" stroke="#c52828" stroke-width="2"/>`
      : "";
  const legend = createLegendSvg(fitCurve.length > 1);

  const axes = [
    `<rect x="${MARGIN.left}" y="${MARGIN.top}" width="${plotW}" height="${plotH}" fill="none" stroke="#111" stroke-width="1.2"/>`,
    ...scale.xTicks.map((tick) => {
      const x = tx(tick);
      return `<line x1="${x}" x2="${x}" y1="${height - MARGIN.bottom}" y2="${height - MARGIN.bottom - 7}" stroke="#111"/><line x1="${x}" x2="${x}" y1="${MARGIN.top}" y2="${MARGIN.top + 7}" stroke="#111"/><text x="${x}" y="${height - MARGIN.bottom + 25}" text-anchor="middle">${formatTick(tick, scale.xStep)}</text>`;
    }),
    ...scale.yTicks.map((tick) => {
      const y = ty(tick);
      return `<line x1="${MARGIN.left}" x2="${MARGIN.left + 7}" y1="${y}" y2="${y}" stroke="#111"/><line x1="${width - MARGIN.right}" x2="${width - MARGIN.right - 7}" y1="${y}" y2="${y}" stroke="#111"/><text x="${MARGIN.left - 12}" y="${Number(y) + 4}" text-anchor="end">${formatTick(tick, scale.yStep)}</text>`;
    }),
    `<text x="${width / 2}" y="${height - 18}" text-anchor="middle" font-size="18">${escapeHtml(axisLabels.x)}</text>`,
    `<text x="22" y="${height / 2}" text-anchor="middle" font-size="18" transform="rotate(-90 22 ${height / 2})">${escapeHtml(axisLabels.y)}</text>`,
    fitResult ? `<text x="${width - MARGIN.right}" y="24" font-size="16" text-anchor="end">${escapeHtml(fitResult.modelName)}</text>` : "",
  ].join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="100%" height="100%" fill="#fff"/>
<g font-family="'Times New Roman', Times, serif" font-size="15" fill="#111">
<clipPath id="${clipId}"><rect x="${MARGIN.left}" y="${MARGIN.top}" width="${plotW}" height="${plotH}"/></clipPath>
<g clip-path="url(#${clipId})">${circles}${fitLine}</g>
${axes}
${legend}
</g>
</svg>`;
}

function createLegendSvg(hasFit: boolean): string {
  const legendX = MARGIN.left;
  const legendY = MARGIN.top - 24;
  const parts = [
    `<circle cx="${legendX}" cy="${legendY}" r="3.5" fill="#111" fill-opacity="0.56"/>`,
    `<text x="${legendX + 13}" y="${legendY + 4}">data</text>`,
  ];
  if (hasFit) {
    parts.push(
      `<line x1="${legendX + 63}" x2="${legendX + 100}" y1="${legendY}" y2="${legendY}" stroke="#c52828" stroke-width="2"/>`,
      `<text x="${legendX + 110}" y="${legendY + 4}">fit</text>`,
    );
  }
  return parts.join("");
}
