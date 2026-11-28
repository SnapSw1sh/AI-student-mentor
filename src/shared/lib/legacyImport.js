export function runLegacyImport(key, signal, migrate) {
  if (navigator.locks) return navigator.locks.request(key, { signal }, migrate);
  signal.throwIfAborted();
  return migrate();
}

export function findImportName(name, limit, existing, matches) {
  let candidate = name.trim();
  for (let number = 1; ; number += 1) {
    const found = existing.find((item) => item.name.toLowerCase() === candidate.toLowerCase());
    if (!found || matches(found)) return { name: candidate, existing: found };
    const suffix = number === 1 ? ' (из браузера)' : ` (из браузера ${number})`;
    candidate = name.trim().slice(0, limit - suffix.length).trimEnd() + suffix;
  }
}
