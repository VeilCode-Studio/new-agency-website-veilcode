/** Date.toString() discards milliseconds; keep them when comparing DB versions. */
export function matchesRecordVersion(actual: unknown, expected: string): boolean {
  const actualTime = actual instanceof Date ? actual.getTime() : new Date(String(actual)).getTime();
  const expectedTime = new Date(expected).getTime();
  return Number.isFinite(actualTime) && Number.isFinite(expectedTime) && actualTime === expectedTime;
}
