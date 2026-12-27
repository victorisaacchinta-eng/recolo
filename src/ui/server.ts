import type { AskReply, AskRequest, OpenReply, PageReply, ReadReply, StateReply, TellReply, TellRequest } from '../shared/api.js';
import type { Lang } from '../shared/pages.js';
import { toWav } from '../shared/wav.js';
import { troubleOf, type Trouble } from '../shared/words.js';

/** Carries one of our own code words, nothing else. */
export class Refused extends Error {
  constructor(readonly trouble: Trouble) {
    super(trouble);
  }
}

async function ask<T>(path: string, init: RequestInit = {}, patienceMs = 15_000): Promise<T> {
  let reply: Response;
  let body: unknown;
  try {
    reply = await fetch(`/api/${path}`, { signal: AbortSignal.timeout(patienceMs), ...init });
    body = await reply.json();
  } catch {
    throw new Refused('slow');
  }
  if (!reply.ok) throw new Refused(troubleOf((body as { error?: unknown } | null)?.error));
  return body as T;
}

const json = (body: object): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export interface Server {
  state(): Promise<StateReply>;
  open(page: string, own?: string): Promise<OpenReply>;
  /** Sends a photo of a page. The answer is a job that has to be asked about. */
  read(photo: Blob): Promise<ReadReply>;
  page(job: string): Promise<PageReply>;
  /** A question about an own page, read aloud. */
  say(question: { ticket: string; own: string; idea: number; lang: Lang; shy: boolean } | { ticket: string; asked: string }): Promise<Blob>;
  /** A question in a language that the page does not speak. */
  ask(question: AskRequest): Promise<AskReply>;
  tell(request: TellRequest, sound?: Float32Array): Promise<TellReply>;
  crash(job: string): void;
}

/** A judge's link looks like recolo-read.vercel.app/?for=a-long-random-name */
const link = () => new URLSearchParams(location.search).get('for') ?? undefined;

export const server: Server = {
  state: () => ask('state'),
  open: (page, own) => ask('open', json({ page, own, link: link() })),
  read: (photo) =>
    ask(link() ? `read?for=${encodeURIComponent(link()!)}` : 'read', { method: 'POST', headers: { 'content-type': photo.type }, body: photo }, 40_000),
  // The last of these calls also makes the lines and the questions, which takes a while.
  page: (job) => ask('page', json({ job }), 58_000),
  async say(question) {
    const reply = await fetch('/api/say', { ...json(question), signal: AbortSignal.timeout(8_000) });
    if (!reply.ok) throw new Refused('broken');
    return reply.blob();
  },
  ask: (question) => ask('ask', json(question), 6_000),
  tell(request, sound) {
    if (!sound) return ask('tell', json(request));
    const form = new FormData();
    form.set('sound', new Blob([toWav(sound)], { type: 'audio/wav' }));
    form.set('about', JSON.stringify(request));
    return ask('tell', { method: 'POST', body: form });
  },
  crash(job) {
    void fetch('/api/crash', { ...json({ job }), keepalive: true }).catch(() => undefined);
  },
};
