/** Which grid axis advances the letter part of a label such as "A1". */
export type GridLetterAxis = "rows" | "columns";

// Letters followed by digits, nothing else: "A1", "bb07". Anything else is not
// a sequence the editor can continue, so it is copied unchanged.
const sequence = /^([A-Za-z]+)(\d+)$/;

// Spreadsheet-style column names: A…Z, AA…AZ, BA… (bijective base 26).
function lettersToIndex(letters: string): number {
  let index = 0;
  for (const letter of letters.toUpperCase()) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

function indexToLetters(index: number): string {
  let letters = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  }
  return letters;
}

/**
 * Label of the cell `column` steps and `row` steps away from the source cell,
 * which is (0, 0) and keeps `label` itself. Both offsets count away from the
 * source, whatever direction the grid grows in.
 */
export function gridLabel(
  label: string,
  column: number,
  row: number,
  letterAxis: GridLetterAxis,
): string {
  const match = sequence.exec(label);
  if (!match) return label;
  const [, letters = "", digits = ""] = match;
  const letterSteps = letterAxis === "rows" ? row : column;
  const numberSteps = letterAxis === "rows" ? column : row;

  const nextLetters = indexToLetters(lettersToIndex(letters) + letterSteps);
  // "a1" continues in lower case; "A1" and mixed case continue in upper case.
  const cased =
    letters === letters.toLowerCase() ? nextLetters.toLowerCase() : nextLetters;
  // "A01" keeps its width: A02 … A10 … A100.
  const number = String(Number(digits) + numberSteps).padStart(
    digits.length,
    "0",
  );
  return cased + number;
}
