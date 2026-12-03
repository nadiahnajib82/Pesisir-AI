// Shared message formatting for the import pipeline (T-4).

/** Bullet list for error messages; long lists are cut after `max` lines. */
export function bulletList(lines: string[], max = 20): string {
  const shown = lines.slice(0, max).map((l) => `  - ${l}`);
  if (lines.length > max) shown.push(`  - … and ${lines.length - max} more`);
  return shown.join('\n');
}
