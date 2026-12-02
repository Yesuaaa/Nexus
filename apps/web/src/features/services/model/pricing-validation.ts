/** Recognized currency codes supplied by the browser's internationalization data. */
const currencyCodes = new Set(Intl.supportedValuesOf("currency"))

export function isValidCurrency(value: string) {
  return /^[A-Z]{3}$/.test(value) && currencyCodes.has(value)
}
