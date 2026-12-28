/**
 * What an invite link carries, and what follows from it: one random key, from
 * which both devices derive the room's name, the cipher every note is sealed
 * with and the seed of the match. The key stays in the link's fragment, which
 * browsers never send to a server.
 */
export type Side = 'host' | 'guest';
export const other = (side: Side): Side => (side === 'host' ? 'guest' : 'host');

export const hex = (bytes: Uint8Array): string => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const toBase64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), c => c.charCodeAt(0));

export async function sha256(text: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

export interface Room {
  name: string;
  /** A secret only this link's holders can derive, one for each purpose. */
  secret(purpose: string): Promise<Uint8Array<ArrayBuffer>>;
  seal(value: unknown): Promise<string>;
  /** Null for anything that was not sealed with this room's key. */
  open(sealed: string): Promise<unknown>;
}

export const newKey = (): string => hex(crypto.getRandomValues(new Uint8Array(16)));
export const isKey = (key: string): boolean => /^[0-9a-f]{32}$/.test(key);

export async function openRoom(key: string): Promise<Room> {
  const secret = (purpose: string) => sha256(`${key}|${purpose}`);
  const cipher = await crypto.subtle.importKey('raw', await secret('cipher'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    name: hex((await secret('name')).slice(0, 16)),
    secret,
    async seal(value) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cipher, new TextEncoder().encode(JSON.stringify(value))));
      const out = new Uint8Array(12 + body.length);
      out.set(iv);
      out.set(body, 12);
      return toBase64(out);
    },
    async open(sealed) {
      try {
        const bytes = fromBase64(sealed);
        const body = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, cipher, bytes.slice(12));
        return JSON.parse(new TextDecoder().decode(body));
      } catch {
        return null;
      }
    }
  };
}
