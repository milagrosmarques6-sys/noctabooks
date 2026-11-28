function fallbackDigest(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function hashPasswordForEmail(email: string, password: string): Promise<string> {
  const cleanEmail = email.trim().toLowerCase();
  const payload = `noctabooks_v1:${cleanEmail}:${password}`;
  try {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(payload);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `sha256_${hex}`;
    }
  } catch {
    // Fallback if subtle crypto is restricted in non-HTTPS context
  }
  return fallbackDigest(payload);
}

export async function verifyPasswordForEmail(
  email: string,
  password: string,
  storedHash?: string,
): Promise<boolean> {
  if (!storedHash) return false;
  const candidate = await hashPasswordForEmail(email, password);
  if (candidate === storedHash) return true;
  if (storedHash.startsWith('fb_')) {
    const payload = `noctabooks_v1:${email.trim().toLowerCase()}:${password}`;
    return fallbackDigest(payload) === storedHash;
  }
  return false;
}
