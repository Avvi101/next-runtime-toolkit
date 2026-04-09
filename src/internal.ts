export function isDevelopmentEnvironment(): boolean {
  return process.env.NODE_ENV === 'development';
}

export function stableSerialize(value: unknown): string {
  try {
    const json = JSON.stringify(value);
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
}

export function displayValue(value: unknown, maxLength = 72): string {
  const serialized = stableSerialize(value);
  return serialized.length <= maxLength
    ? serialized
    : `${serialized.slice(0, maxLength - 3)}...`;
}

export function trimFilePath(filePath: string): string {
  const parts = filePath.split('/');
  return parts.slice(Math.max(0, parts.length - 3)).join('/');
}

export function joinPathSegments(root: string, filePath: string): string {
  return `${root.replace(/\/+$/, '')}/${filePath.replace(/^\/+/, '')}`;
}

