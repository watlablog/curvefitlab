import {
  DataEditor,
  GridCellKind,
  type EditableGridCell,
  type GridCell,
  type GridColumn,
  type GridSelection,
  type Item,
} from "@glideapps/glide-data-grid";
import { Clipboard, Eraser, FlaskConical, TableProperties } from "lucide-react";
import { useCallback, useMemo } from "react";
import type { GridRow, RawGridRow } from "../types";
import { parseDelimitedText, rowHasIssue, rowsFromMatrix } from "../data/parseData";

type SpreadsheetInputProps = {
  rows: GridRow[];
  rawRows: RawGridRow[];
  onRowsChange: (rows: RawGridRow[]) => void;
  onLoadSample: () => void;
  onLoadLargeSample: () => void;
  onClear: () => void;
};

const MIN_VISIBLE_ROWS = 28;

export function SpreadsheetInput({
  rows,
  rawRows,
  onRowsChange,
  onLoadSample,
  onLoadLargeSample,
  onClear,
}: SpreadsheetInputProps) {
  const columns = useMemo<GridColumn[]>(
    () => [
      { id: "x", title: "x", width: 180, grow: 1 },
      { id: "y", title: "y", width: 180, grow: 1 },
    ],
    [],
  );

  const displayRows = Math.max(rawRows.length + 8, MIN_VISIBLE_ROWS);

  const getCellContent = useCallback(
    ([col, rowIndex]: Item): GridCell => {
      const row = rows[rowIndex] ?? rawRows[rowIndex];
      const value = col === 0 ? row?.xRaw ?? "" : row?.yRaw ?? "";
      const columnKey = col === 0 ? "x" : "y";
      const hasError = row && "issues" in row ? rowHasIssue(row, columnKey, "error") : false;
      const hasWarning = row && "issues" in row ? rowHasIssue(row, columnKey, "warning") : false;
      return {
        kind: GridCellKind.Text,
        data: value,
        displayData: value,
        allowOverlay: true,
        copyData: value,
        contentAlign: "right",
        themeOverride: hasError
          ? {
              bgCell: "#3b1719",
              textDark: "#ffd6d6",
              accentColor: "#ff6b6b",
            }
          : hasWarning
            ? {
                bgCell: "#302712",
                textDark: "#ffe7a3",
                accentColor: "#dba400",
              }
            : undefined,
      };
    },
    [rawRows, rows],
  );

  const writeCell = useCallback(
    (currentRows: RawGridRow[], col: number, rowIndex: number, value: string): RawGridRow[] => {
      const next = ensureRows(currentRows, rowIndex + 1);
      const row = next[rowIndex];
      next[rowIndex] = col === 0 ? { ...row, xRaw: value } : { ...row, yRaw: value };
      return trimTrailingEmptyRows(next);
    },
    [],
  );

  const onCellEdited = useCallback(
    ([col, rowIndex]: Item, newValue: EditableGridCell) => {
      onRowsChange(writeCell(rawRows, col, rowIndex, cellToString(newValue)));
    },
    [onRowsChange, rawRows, writeCell],
  );

  const onPaste = useCallback(
    (target: Item, values: readonly (readonly string[])[]) => {
      const parsed =
        values.length > 0 && values.every((row) => row.length <= 1)
          ? parseDelimitedText(values.map((row) => row[0] ?? "").join("\n"))
          : values.map((row) => [...row]);
      let next = [...rawRows];
      parsed.forEach((row, rowOffset) => {
        row.slice(0, 2).forEach((value, colOffset) => {
          next = writeCell(next, target[0] + colOffset, target[1] + rowOffset, value);
        });
      });
      onRowsChange(trimTrailingEmptyRows(next));
      return false;
    },
    [onRowsChange, rawRows, writeCell],
  );

  const onDelete = useCallback(
    (selection: GridSelection) => {
      const range = selection.current?.range;
      if (!range) return true;
      let next = [...rawRows];
      for (let row = range.y; row < range.y + range.height; row += 1) {
        for (let col = range.x; col < range.x + range.width; col += 1) {
          next = writeCell(next, col, row, "");
        }
      }
      onRowsChange(trimTrailingEmptyRows(next));
      return true;
    },
    [onRowsChange, rawRows, writeCell],
  );

  async function pasteFromClipboard() {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) return;
    const nextRows = rowsFromMatrix(parseDelimitedText(text), 1);
    onRowsChange(nextRows);
  }

  return (
    <section className="panel input-panel">
      <div className="panel-header">
        <div>
          <h2>Data Table</h2>
          <p>Paste x-y columns from Excel, CSV, or a spreadsheet.</p>
        </div>
        <div className="button-row">
          <button type="button" className="icon-button" onClick={pasteFromClipboard}>
            <Clipboard size={16} />
            <span>Paste</span>
          </button>
          <button type="button" className="icon-button" onClick={onLoadSample}>
            <FlaskConical size={16} />
            <span>Sample</span>
          </button>
          <button type="button" className="icon-button" onClick={onLoadLargeSample}>
            <TableProperties size={16} />
            <span>100k</span>
          </button>
          <button type="button" className="icon-button danger" onClick={onClear}>
            <Eraser size={16} />
            <span>Clear</span>
          </button>
        </div>
      </div>
      <div className="grid-shell">
        <DataEditor
          getCellContent={getCellContent}
          columns={columns}
          rows={displayRows}
          rowMarkers="number"
          smoothScrollX
          smoothScrollY
          width="100%"
          height="100%"
          rowHeight={24}
          headerHeight={28}
          freezeColumns={0}
          getCellsForSelection
          onCellEdited={onCellEdited}
          onPaste={onPaste}
          onDelete={onDelete}
          theme={{
            accentColor: "#58a6ff",
            accentLight: "rgba(88, 166, 255, 0.16)",
            bgCell: "#111827",
            bgCellMedium: "#182233",
            bgHeader: "#0f172a",
            bgHeaderHasFocus: "#172033",
            bgHeaderHovered: "#172033",
            bgBubble: "#253047",
            textDark: "#e5eefc",
            textMedium: "#aab7cc",
            textLight: "#7f8ba3",
            borderColor: "rgba(148, 163, 184, 0.24)",
            fontFamily: "Inter, system-ui, sans-serif",
          }}
        />
      </div>
    </section>
  );
}

function ensureRows(rows: RawGridRow[], minRows: number): RawGridRow[] {
  if (rows.length >= minRows) return [...rows];
  const next = [...rows];
  let id = Math.max(0, ...next.map((row) => row.id)) + 1;
  while (next.length < minRows) {
    next.push({ id, xRaw: "", yRaw: "" });
    id += 1;
  }
  return next;
}

function trimTrailingEmptyRows(rows: RawGridRow[]): RawGridRow[] {
  let last = rows.length - 1;
  while (last >= 0 && rows[last].xRaw.trim() === "" && rows[last].yRaw.trim() === "") {
    last -= 1;
  }
  return rows.slice(0, Math.max(last + 1, 1));
}

function cellToString(cell: EditableGridCell): string {
  if ("data" in cell) {
    const data = cell.data;
    if (typeof data === "number") return Number.isFinite(data) ? String(data) : "";
    if (typeof data === "string") return data;
    if (typeof data === "boolean") return data ? "1" : "0";
  }
  if ("displayData" in cell) return String(cell.displayData);
  return "";
}
