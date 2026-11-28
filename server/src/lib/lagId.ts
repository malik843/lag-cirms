export const LAG_ID_REGEX = /^(LAG\d{6}|LAG-\d{4}-\d{4})$/

export function normalizeLagId(input: string): string {
  return input.trim().toUpperCase()
}

export function isValidLagId(input: string): boolean {
  return LAG_ID_REGEX.test(input)
}
