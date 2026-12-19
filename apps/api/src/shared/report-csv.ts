/** Not a formula risk, and an apostrophe would turn the amount into text. */
const negativeNumber = /^-\d+(\.\d+)?$/

export function quoteCsvField(value: string) {
  return '"' + value.replaceAll('"', '""') + '"'
}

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
            return quoteCsvField(safe)
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  )
}
