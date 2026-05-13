import { describe, expect, it } from "vitest";
import { normalizePasteMatrix, parsePasteMatrix } from "./pasteMatrix";

describe("paste matrix normalization", () => {
  it("parses spreadsheet text from a single clipboard cell", () => {
    expect(parsePasteMatrix([["0\t10\n1\t20"]])).toEqual([
      ["0", "10"],
      ["1", "20"],
    ]);
  });

  it("keeps ordinary x-y columns unchanged", () => {
    const matrix = [
      ["0", "10"],
      ["1", "20"],
      ["2", "30"],
    ];
    expect(normalizePasteMatrix(matrix, 0)).toEqual(matrix);
  });

  it("keeps a normal 11 row by 2 column spreadsheet paste unchanged", () => {
    const matrix = Array.from({ length: 11 }, (_, index) => [String(index), String(index)]);
    expect(normalizePasteMatrix(matrix, 0)).toEqual(matrix);
  });

  it("transposes two row-vectors into x-y rows when pasted into the x column", () => {
    expect(
      normalizePasteMatrix(
        [
          ["0", "1", "2"],
          ["10", "20", "30"],
        ],
        0,
      ),
    ).toEqual([
      ["0", "10"],
      ["1", "20"],
      ["2", "30"],
    ]);
  });

  it("turns a long single row into a vertical column", () => {
    expect(normalizePasteMatrix([["0", "1", "2"]], 0)).toEqual([["0"], ["1"], ["2"]]);
  });
});
