/** Not a formula risk, and an apostrophe would turn the amount into text. */
const negativeNumber = /^-\d+(\.\d+)?$/

export function reportCsv<Row extends { cells: readonly string[] }>(
  columns: readonly string[],
  rows: readonly Row[],
) {
  return (
    "\uFEFF" +
    [columns, ...rows.map(({ cells }) => cells)]
      .map((cells) =>
        cells
          .map((cell) => {
            const safe =
              /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(cell) &&
              !negativeNumber.test(cell)
                ? "'" + cell
                : cell
            return '"' + safe.replaceAll('"', '""') + '"'
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  )
}
