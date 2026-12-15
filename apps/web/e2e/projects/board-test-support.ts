import type { Locator } from "@playwright/test"

export async function dropBoardTask(card: Locator, column: Locator) {
  const dataTransfer = await card
    .page()
    .evaluateHandle(() => new DataTransfer())
  try {
    await card.dispatchEvent("dragstart", { dataTransfer })
    await column.dispatchEvent("dragover", { dataTransfer })
    await column.dispatchEvent("drop", { dataTransfer })
  } finally {
    await dataTransfer.dispose()
  }
}
