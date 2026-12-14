const memoryCache = new Map<string, unknown>();

export function getCached<T>(key: string): T | null {
  return (memoryCache.get(key) as T | undefined) ?? null;
}

export function setCached<T>(key: string, value: T): void {
  memoryCache.set(key, value);
}
