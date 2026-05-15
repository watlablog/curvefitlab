import {
  CompactSelection,
  DataEditor,
  GridCellKind,
  type EditListItem,
  type EditableGridCell,
  type GridCell,
  type GridColumn,
  type GridSelection,
  type Item,
  type Rectangle,
} from "@glideapps/glide-data-grid";
import { Eraser, FlaskConical } from "lucide-react";
import { useCallback, useMemo, useState, type ClipboardEvent } from "react";
import type { AxisLabels, GridRow, RawGridRow } from "../types";
import { rowHasIssue } from "../data/parseData";
import { normalizePasteMatrix, parsePasteMatrix } from "../data/pasteMatrix";

type SpreadsheetInputProps = {
  rows: GridRow[];
  rawRows: RawGridRow[];
  axisLabels: AxisLabels;
  onRowsChange: (rows: RawGridRow[]) => void;
  onLoadSample: () => void;
  onClear: () => void;
};

const MIN_VISIBLE_ROWS = 28;
const EMPTY_GRID_SELECTION: GridSelection = {
  columns: CompactSelection.empty(),
  rows: CompactSelection.empty(),
  current: undefined,
};

export function SpreadsheetInput({
  rows,
  rawRows,
  axisLabels,
  onRowsChange,
  onLoadSample,
  onClear,
}: SpreadsheetInputProps) {
  const [gridSelection, setGridSelection] = useState<GridSelection>(EMPTY_GRID_SELECTION);

  const columns = useMemo<GridColumn[]>(
    () => [
      { id: "x", title: axisLabels.x, width: 180, grow: 1 },
      { id: "y", title: axisLabels.y, width: 180, grow: 1 },
    ],
    [axisLabels.x, axisLabels.y],
  );

  const displayRows = Math.max(rawRows.length + 8, MIN_VISIBLE_ROWS);

  const getCellContent = useCallback(
    ([col, rowIndex]: Item): GridCell => {
      const rawRow = rawRows[rowIndex];
      const validatedRow = rows[rowIndex];
      const value =
        col === 0
          ? rawRow?.xRaw ?? validatedRow?.xRaw ?? ""
          : rawRow?.yRaw ?? validatedRow?.yRaw ?? "";
      const columnKey = col === 0 ? "x" : "y";
      const hasError = validatedRow ? rowHasIssue(validatedRow, columnKey, "error") : false;
      const hasWarning = validatedRow ? rowHasIssue(validatedRow, columnKey, "warning") : false;
      return {
        kind: GridCellKind.Text,
        data: value,
        displayData: value,
        allowOverlay: true,
        readonly: false,
        activationBehaviorOverride: "double-click",
        copyData: value,
        contentAlign: "right",
        themeOverride: hasError
          ? {
              bgCell: "#3a2f12",
              textDark: "#ffe8a3",
              accentColor: "#eab308",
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

  const setCellValue = useCallback(
    (currentRows: RawGridRow[], col: number, rowIndex: number, value: string): RawGridRow[] => {
      if (col < 0 || col > 1 || rowIndex < 0) return currentRows;
      const next = ensureRows(currentRows, rowIndex + 1);
      const row = next[rowIndex];
      next[rowIndex] = col === 0 ? { ...row, xRaw: value } : { ...row, yRaw: value };
      return next;
    },
    [],
  );

  const writeCell = useCallback(
    (currentRows: RawGridRow[], col: number, rowIndex: number, value: string): RawGridRow[] =>
      trimTrailingEmptyRows(setCellValue(currentRows, col, rowIndex, value)),
    [setCellValue],
  );

  const onCellEdited = useCallback(
    ([col, rowIndex]: Item, newValue: EditableGridCell) => {
      onRowsChange(writeCell(rawRows, col, rowIndex, cellToString(newValue)));
    },
    [onRowsChange, rawRows, writeCell],
  );

  const onCellsEdited = useCallback(
    (edits: readonly EditListItem[]) => {
      let next = [...rawRows];
      for (const edit of edits) {
        next = setCellValue(next, edit.location[0], edit.location[1], cellToString(edit.value));
      }
      onRowsChange(trimTrailingEmptyRows(next));
      return true;
    },
    [onRowsChange, rawRows, setCellValue],
  );

  const writePasteMatrix = useCallback(
    (target: Item, values: readonly (readonly string[])[]) => {
      const [startCol, startRow] = pasteStartCell(target);
      const parsed = normalizePasteMatrix(parsePasteMatrix(values), startCol);
      let next = [...rawRows];
      parsed.forEach((row, rowOffset) => {
        row.forEach((value, colOffset) => {
          const col = startCol + colOffset;
          if (col <= 1) next = setCellValue(next, col, startRow + rowOffset, value);
        });
      });
      onRowsChange(trimTrailingEmptyRows(next));
    },
    [onRowsChange, rawRows, setCellValue],
  );

  const onPasteCapture = useCallback(
    (event: ClipboardEvent<HTMLDivElement>) => {
      const text = event.clipboardData.getData("text/plain");
      if (!text.trim()) return;

      event.preventDefault();
      event.stopPropagation();
      writePasteMatrix(pasteTargetFromSelection(gridSelection), [[text]]);
    },
    [gridSelection, writePasteMatrix],
  );

  const onPaste = useCallback(
    (target: Item, values: readonly (readonly string[])[]) => {
      writePasteMatrix(target, values);
      return false;
    },
    [writePasteMatrix],
  );

  const onDelete = useCallback(
    (selection: GridSelection) => {
      let next = [...rawRows];
      const clearRange = (range: Rectangle) => {
        for (let row = range.y; row < range.y + range.height; row += 1) {
          for (let col = range.x; col < range.x + range.width; col += 1) {
            next = setCellValue(next, col, row, "");
          }
        }
      };

      if (selection.current) {
        clearRange(selection.current.range);
        selection.current.rangeStack.forEach(clearRange);
      }
      forEachSelectionIndex(selection.rows, (row) => clearRange({ x: 0, y: row, width: 2, height: 1 }));
      forEachSelectionIndex(selection.columns, (col) => clearRange({ x: col, y: 0, width: 1, height: rawRows.length }));

      onRowsChange(trimTrailingEmptyRows(next));
      return false;
    },
    [onRowsChange, rawRows, setCellValue],
  );

  return (
    <section className="panel input-panel">
      <div className="panel-header">
        <div>
          <h2>Data Table</h2>
          <p>Paste x-y columns from Excel, CSV, or a spreadsheet.</p>
        </div>
        <div className="button-row">
          <button type="button" className="icon-button" onClick={onLoadSample}>
            <FlaskConical size={16} />
            <span>Sample</span>
          </button>
          <button type="button" className="icon-button danger" onClick={onClear}>
            <Eraser size={16} />
            <span>Clear</span>
          </button>
        </div>
      </div>
      <div className="grid-shell" onPasteCapture={onPasteCapture}>
        <DataEditor
          getCellContent={getCellContent}
          columns={columns}
          rows={displayRows}
          rowMarkers="number"
          smoothScrollX
          smoothScrollY
          width="100%"
          height="100%"
          rowHeight={20}
          headerHeight={24}
          freezeColumns={0}
          getCellsForSelection
          keybindings={{ paste: false }}
          editOnType={false}
          cellActivationBehavior="double-click"
          gridSelection={gridSelection}
          onGridSelectionChange={setGridSelection}
          onCellEdited={onCellEdited}
          onCellsEdited={onCellsEdited}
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

function forEachSelectionIndex(selection: CompactSelection, callback: (index: number) => void) {
  for (const index of selection) callback(index);
}

function pasteStartCell(target: Item): Item {
  const col = clampDataColumn(target[0]);
  const row = Math.max(0, Math.trunc(target[1]));
  return [col, row];
}

function pasteTargetFromSelection(selection: GridSelection | null): Item {
  if (selection?.current) {
    return pasteStartCell([selection.current.range.x, selection.current.range.y]);
  }

  if (selection?.columns.length === 1) {
    return [clampDataColumn(selection.columns.first() ?? 0), 0];
  }

  if (selection?.rows.length === 1) {
    return [0, Math.max(0, selection.rows.first() ?? 0)];
  }

  return [0, 0];
}

function clampDataColumn(col: number): 0 | 1 {
  return col <= 0 ? 0 : 1;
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
