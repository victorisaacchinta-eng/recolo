import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Counter } from './counter.js';

/**
 * Tickets and the guest cookie carry a seal, so changing them in the browser
 * makes them worthless. The secret for it is made once by the counter itself.
 * Nobody has to set it and nobody has to know it.
 */
const SECRET_KEY = 'recolo:secret';
const secrets = new WeakMap<Counter, string>();

export async function secretOf(counter: Counter): Promise<string> {
  const known = secrets.get(counter);
  if (known) return known;
  await counter.run('SET', SECRET_KEY, randomBytes(32).toString('base64url'), 'NX');
  const secret = String(await counter.run('GET', SECRET_KEY));
  secrets.set(counter, secret);
  return secret;
}

function sign(secret: string, text: string): string {
  return createHmac('sha256', secret).update(text).digest('base64url');
}

export function seal(secret: string, kind: string, content: object): string {
  const body = Buffer.from(JSON.stringify(content)).toString('base64url');
  return `${body}.${sign(secret, `${kind}.${body}`)}`;
}

export function open<T>(secret: string, kind: string, sealed: string): T | undefined {
  const [body, seal, more] = sealed.split('.');
  if (!body || !seal || more !== undefined) return undefined;
  const given = Buffer.from(seal);
  const right = Buffer.from(sign(secret, `${kind}.${body}`));
  if (given.length !== right.length || !timingSafeEqual(given, right)) return undefined;
  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
}

/** Long addresses belong to a whole house. Only the first half says which one. */
function house(address: string): string {
  if (!address.includes(':')) return address;
  const [front = '', back] = address.split('::');
  const [first, last] = [front, back ?? ''].map((half) => half.split(':').filter(Boolean)) as [string[], string[]];
  const gap = back === undefined ? 0 : Math.max(0, 8 - first.length - last.length);
  return [...first, ...Array<string>(gap).fill('0'), ...last].slice(0, 4).join(':');
}

/** The internet address is only kept scrambled, differently every day. */
export async function scramble(counter: Counter, address: string, day: string): Promise<string> {
  return sign(await secretOf(counter), `address.${day}.${house(address)}`).slice(0, 22);
}

export function newId(): string {
  return randomBytes(12).toString('base64url');
}
