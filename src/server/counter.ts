/**
 * The counter lives outside our server, in a small Redis that Upstash runs.
 * It holds numbers and switches. Never a voice, a photo or a text.
 */
export interface Counter {
  run(...command: (string | number)[]): Promise<unknown>;
}

export class CounterDown extends Error {}

export function upstash(url: string, token: string): Counter {
  return {
    async run(...command) {
      let reply: Response;
      try {
        reply = await fetch(url, {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify(command),
          signal: AbortSignal.timeout(2_000),
        });
      } catch {
        throw new CounterDown();
      }
      if (!reply.ok) throw new CounterDown();
      const { result } = (await reply.json()) as { result: unknown };
      return result;
    },
  };
}

/** Vercel names these two after the store. Both spellings exist. */
export function counterFrom(env: NodeJS.ProcessEnv): Counter | undefined {
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? upstash(url, token) : undefined;
}
