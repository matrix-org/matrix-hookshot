import semver from "semver";

/**
 * Check a version against a semver range. Non-negative integer versions
 * are treated as major versions (for example, 1 means 1.0.0).
 */
export function isVersionInRange(
  value: unknown,
  supportedRange: string,
): boolean {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
    value = `${value}.0.0`;
  }
  return typeof value === "string" && semver.satisfies(value, supportedRange);
}
