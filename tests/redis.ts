import { connect } from 'node:net';
import { CounterDown, type Counter } from '../src/server/counter.js';

/** Talks to a real Redis, so the script that guards the credits is tested as it runs. */
export function redis(port = Number(process.env.REDIS_PORT ?? 6379)): Counter & { close(): void } {
  const socket = connect(port, '127.0.0.1');
  const waiting: { done(value: unknown): void; fail(error: Error): void }[] = [];
  let buffer: Buffer = Buffer.alloc(0);

  function read(at: number): [unknown, number] | undefined {
    const end = buffer.indexOf('\r\n', at);
    if (end < 0) return undefined;
    const line = buffer.toString('utf8', at + 1, end);
    const next = end + 2;
    switch (String.fromCharCode(buffer[at]!)) {
      case '+':
        return [line, next];
      case '-':
        return [new Error(line), next];
      case ':':
        return [Number(line), next];
      case '$': {
        const size = Number(line);
        if (size < 0) return [null, next];
        return buffer.length < next + size + 2 ? undefined : [buffer.toString('utf8', next, next + size), next + size + 2];
      }
      default: {
        const list: unknown[] = [];
        let place = next;
        for (let i = 0; i < Number(line); i++) {
          const one = read(place);
          if (!one) return undefined;
          list.push(one[0]);
          place = one[1];
        }
        return [list, place];
      }
    }
  }

  socket.on('data', (data) => {
    buffer = Buffer.concat([buffer, data as Buffer]);
    for (let one = read(0); buffer.length > 0 && one; one = buffer.length > 0 ? read(0) : undefined) {
      buffer = buffer.subarray(one[1]);
      const next = waiting.shift()!;
      if (one[0] instanceof Error) next.fail(one[0]);
      else next.done(one[0]);
    }
  });
  socket.on('error', () => waiting.splice(0).forEach((one) => one.fail(new CounterDown())));

  return {
    run(...command) {
      return new Promise((done, fail) => {
        waiting.push({ done, fail });
        const parts = command.map((one) => Buffer.from(String(one)));
        const head = `*${parts.length}\r\n`;
        socket.write(head + parts.map((one) => `$${one.length}\r\n${one.toString()}\r\n`).join(''));
      });
    },
    close: () => void socket.destroy(),
  };
}
