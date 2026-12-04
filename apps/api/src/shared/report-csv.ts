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
            const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(cell)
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
