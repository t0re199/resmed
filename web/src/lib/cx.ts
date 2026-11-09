/** Join class names, skipping falsy entries. */
export function cx(...classes: readonly (string | false | null | undefined)[]): string {
  return classes.filter((value): value is string => typeof value === 'string' && value !== '').join(' ');
}
