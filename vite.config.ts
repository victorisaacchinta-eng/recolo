import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/** `npm run dev` answers /api itself, with the same files that run on Vercel. */
function api(): Plugin {
  return {
    name: 'recolo-api',
    configureServer(dev) {
      dev.middlewares.use('/api', async (request: IncomingMessage, response: ServerResponse) => {
        const name = /^\/(\w+)(\?|$)/.exec(request.url ?? '')?.[1];
        try {
          const file = await dev.ssrLoadModule(`/api/${name}.ts`);
          const work = file[request.method ?? ''] as ((request: Request) => Promise<Response>) | undefined;
          if (!work) throw new Error('No such way in');
          const answer = await work(
            new Request(`http://${request.headers.host}/api/${name}`, {
              method: request.method,
              headers: request.headers as Record<string, string>,
              ...(request.method === 'POST' ? { body: Readable.toWeb(request) as ReadableStream, duplex: 'half' } : {}),
            } as RequestInit),
          );
          response.writeHead(answer.status, Object.fromEntries(answer.headers));
          response.end(Buffer.from(await answer.arrayBuffer()));
        } catch {
          response.writeHead(404).end();
        }
      });
    },
  };
}

/** Only for our own tests: the same page with an invented Sarvam behind it. Never part of a build. */
function invented(): Plugin {
  return {
    name: 'recolo-invented-world',
    apply: 'serve',
    enforce: 'pre',
    resolveId: (id) => (id.endsWith('/server/world.js') ? fileURLToPath(new URL('./tests/world.ts', import.meta.url)) : undefined),
  };
}

export default defineConfig({
  plugins: [api(), ...(process.env.RECOLO_INVENTED ? [invented()] : [])],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: { port: 5173 },
});
