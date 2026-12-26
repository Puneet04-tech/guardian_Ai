/** Simple singular/plural label for counts, e.g. countLabel(1, 'file') -> "1 file". */
export const countLabel = (n: number, one: string, many?: string): string =>
  `${n} ${n === 1 ? one : many || `${one}s`}`;
