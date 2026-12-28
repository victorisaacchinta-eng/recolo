import type { Sound } from '../theatre/theatre.js';

/**
 * Every line of the page has its own note on a harp. The notes belong to raga
 * Mohanam, so they sound well in any order. When a line is missing, a note is
 * missing. When the page is whole, all of them come together.
 *
 * Recorded instruments from the Versilian Community Sample Library, CC0.
 */
const NOTES = 8;
const VARIANTS: Partial<Record<Sound, number>> = { paper: 3, pebble: 3 };
const LONG: ReadonlySet<Sound> = new Set(['water', 'wings', 'thunder']);
const url = (name: string) => `/sound/${name}.mp3`;

export class Sounds {
  private context: AudioContext | undefined;
  private tap: MediaStreamAudioDestinationNode | undefined;
  private readonly sounds = new Map<string, Promise<AudioBuffer | undefined>>();

  /** Has to be called from a click. The files are small and only loaded now. */
  wake(): void {
    if (typeof AudioContext === 'undefined') return;
    this.context ??= new AudioContext();
    void this.context.resume().catch(() => undefined);
    for (const name of ['close', ...Array.from({ length: NOTES }, (_, i) => `note-${i + 1}`)]) this.load(name);
  }

  private load(name: string): Promise<AudioBuffer | undefined> {
    let sound = this.sounds.get(name);
    if (!sound) {
      sound = fetch(url(name))
        .then((reply) => reply.arrayBuffer())
        .then((bytes) => this.context!.decodeAudioData(bytes))
        // A page without sound is still the same page.
        .catch(() => undefined);
      this.sounds.set(name, sound);
    }
    return sound;
  }

  private async play(name: string, volume: number, afterMs = 0): Promise<void> {
    if (!this.context) return;
    const asked = this.context.currentTime + afterMs / 1_000;
    const sound = await this.load(name);
    const context = this.context;
    if (!sound || context.currentTime > asked + 0.6) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sound;
    gain.gain.value = volume;
    source.connect(gain).connect(context.destination);
    if (this.tap) gain.connect(this.tap);
    source.start(Math.max(context.currentTime, asked));
  }

  /**
   * What happens in the paper theatre. While somebody is speaking only the short
   * sounds are played, and softly, so they do not end up in what is heard.
   */
  scene(name: Sound, listening: boolean): void {
    if (listening && LONG.has(name)) return;
    const many = VARIANTS[name];
    const file = many ? `${name}-${1 + Math.floor(Math.random() * many)}` : name;
    void this.play(file, (listening ? 0.12 : 0.4) * (name === 'paper' ? 0.6 : 1));
  }

  /** The same sounds once more as a stream, for a film. */
  get stream(): MediaStream | undefined {
    if (!this.context) return undefined;
    this.tap ??= this.context.createMediaStreamDestination();
    return this.tap.stream;
  }

  /** The cover falls on the pages. It is heard when it lands, not when it starts to turn. */
  close(afterMs: number): void {
    void this.play('close', 0.5, afterMs);
  }

  line(line: number): void {
    void this.play(`note-${(line % NOTES) + 1}`, 0.42);
  }

  /** The whole page: every line once more, quickly, from the first to the last. */
  whole(lines: number): void {
    for (let i = 0; i < Math.min(lines, NOTES); i++) void this.play(`note-${i + 1}`, 0.3, i * 95);
  }
}
