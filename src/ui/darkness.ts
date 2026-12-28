/**
 * The page is always there in full light. This canvas lies over it and is the
 * darkness. Light means taking darkness away, with soft edges, along the line.
 *
 * It paints at a quarter of the size. That is quick on a cheap phone, and the
 * browser makes the edges soft while stretching it.
 */
const SCALE = 0.25;
const DARK = '#392b1e';
/** The dark is not the same everywhere: warm where the stage stands behind the page, and then it runs out into the table. */
const NIGHT = [[0, '#6b4a28'], [0.38, '#432f1c'], [0.72, '#291c10'], [1, '#1d140b']] as const;
/** The colour of the lamp where it has just arrived. A moment later the paper has its own colour. */
const WARM = '#ffb765';

/** Lamplight that runs out does not turn grey, it turns to amber. The darkness beside the words takes this colour. */
const EMBER = '#6e431d';

/** First the words stand in the margin. Then, after a breath, the light comes. */
const BREATH = 420;
/** Lines that light in the same moment do so one after the other. */
const NEXT_LINE = 420;
/** So long the paper keeps some of the warmth of the lamp. */
const SETTLE = 900;

/** How much light arrives this many pixels beside the words. All of it close by, then softly less. */
const light = (away: number) => (away <= 6 ? 1 : 0.95 * Math.exp(-(((away - 6) / 34) ** 1.35)));

/** The same thing as a stack of shapes, from the largest to the smallest. */
const EDGE: readonly { around: number; light: number }[] = Array.from({ length: 22 }, (_, i) => (22 - i) * 5).map((around) => ({
  around,
  light: light(around),
}));

/** Whatever is faint or wide needs only half of the shapes. A cheap phone has less to paint. */
const ROUGH = EDGE.filter((_, i) => i % 2 === 1);

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type LineLight = 'dark' | 'lit' | 'asked';

interface Moving {
  from: number;
  to: number;
  start: number;
  duration: number;
}

const still = (value: number): Moving => ({ from: value, to: value, start: 0, duration: 0 });
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function valueOf(moving: Moving, now: number): number {
  if (moving.duration <= 0 || now >= moving.start + moving.duration) return moving.to;
  if (now <= moving.start) return moving.from;
  return moving.from + (moving.to - moving.from) * easeInOut((now - moving.start) / moving.duration);
}

export class Darkness {
  private boxes: Box[][] = [];
  private lights: LineLight[] = [];
  private runs: Moving[] = [];
  private askedSince = 0;
  private lamp = still(1);
  private frame = 0;
  private width = 0;
  private height = 0;
  private night: string | CanvasGradient = DARK;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  private quiet = new Set<number>();
  private lampIsSilent = true;
  /** What the table was told last. */
  private shown = -1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: {
      /** 1 is full light, 0 is dark. The table around the page follows it. */
      lamp(value: number): void;
      /** The light touches the first word of this line, now. */
      line(line: number): void;
      /** The lamp comes on over a page that was told back completely. */
      whole(): void;
    },
  ) {}

  measure(width: number, height: number, boxes: Box[][]): void {
    this.width = width;
    this.height = height;
    this.boxes = boxes;
    this.canvas.width = Math.ceil(width * SCALE);
    this.canvas.height = Math.ceil(height * SCALE);
    const night = this.canvas.getContext('2d')!.createRadialGradient(width / 2, height * -0.12, 0, width / 2, height * -0.12, Math.hypot(width * 0.5, height * 1.02));
    for (const [at, colour] of NIGHT) night.addColorStop(at, colour);
    this.night = night;
    this.wake();
  }

  /** 1 is full light. A little less when lines got away: they stay dimmer than the ones that are lit. */
  setLamp(to: number): void {
    const now = performance.now();
    if (this.lamp.to === to) return;
    const duration = this.calm.matches ? 300 : to > 0 ? 1_400 : 900;
    // The last line gets its moment before the lamp comes on over everything.
    const start = to > 0 ? Math.max(now, ...this.runs.map((run) => run.start + run.duration + 250)) : now;
    this.lamp = { from: valueOf(this.lamp, now), to, start, duration };
    this.lampIsSilent = !(to === 1 && this.lights.length > 0 && this.lights.every((light) => light === 'lit'));
    this.wake();
  }

  setLines(lights: LineLight[]): void {
    const now = performance.now();
    let order = 0;
    this.runs = lights.map((light, line) => {
      const before = this.lights[line] ?? 'dark';
      const old = this.runs[line] ?? still(0);
      if (light !== 'lit') return still(0);
      if (before === 'lit') return old;
      const rows = this.boxes[line]?.length ?? 1;
      const duration = this.calm.matches ? 300 : Math.min(1_250, 500 + 260 * rows);
      this.quiet.delete(line);
      return { from: 0, to: 1, start: now + BREATH + NEXT_LINE * order++, duration };
    });
    if (lights.includes('asked') && !this.lights.includes('asked')) this.askedSince = now;
    this.lights = [...lights];
    this.wake();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private wake(): void {
    if (!this.frame) this.frame = requestAnimationFrame((now) => this.paint(now));
  }

  private paint(now: number): void {
    this.frame = 0;
    const pen = this.canvas.getContext('2d');
    if (!pen || !this.width) return;
    const lamp = valueOf(this.lamp, now);
    if (lamp !== this.shown) this.on.lamp((this.shown = lamp));
    if (!this.lampIsSilent && now >= this.lamp.start) {
      this.lampIsSilent = true;
      this.on.whole();
    }

    pen.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    pen.globalCompositeOperation = 'source-over';
    pen.globalAlpha = 1;
    pen.clearRect(0, 0, this.width + 4, this.height + 4);
    pen.fillStyle = this.night;
    pen.globalAlpha = 1 - lamp;
    pen.fillRect(0, 0, this.width + 4, this.height + 4);

    let moving = now < this.lamp.start + this.lamp.duration;
    this.lights.forEach((light, line) => {
      const boxes = this.boxes[line] ?? [];
      if (light === 'lit') {
        const run = this.runs[line]!;
        const value = valueOf(run, now);
        if (value > 0 && !this.quiet.has(line)) {
          this.quiet.add(line);
          this.on.line(line);
        }
        if (this.calm.matches) {
          this.ember(pen, boxes, value);
          this.soft(pen, boxes, value);
        } else {
          const reached = upTo(boxes, value);
          this.ember(pen, reached, Math.min(1, value * 6));
          this.soft(pen, reached, Math.min(1, value * 6));
          // The lamp swings in: for a moment more light around the words, and warmer.
          const since = (now - run.start) / (run.duration + SETTLE);
          const swing = since > 0 && since < 1 ? Math.sin(Math.PI * since ** 0.7) : 0;
          if (swing > 0 && lamp < 1) {
            this.soft(pen, reached, 0.22 * swing, 34, ROUGH);
            pen.globalCompositeOperation = 'source-over';
            pen.fillStyle = WARM;
            this.soft(pen, reached, 0.13 * swing, 0, ROUGH);
            pen.fillStyle = DARK;
          }
        }
        moving ||= now < run.start + run.duration + SETTLE;
      } else if (light === 'asked') {
        // Breathes twice, then stays a little lighter, so the eye finds the place.
        const seconds = (now - this.askedSince) / 1_000;
        const breath = this.calm.matches || seconds > 3.2 ? 0 : (1 - Math.cos((seconds / 1.6) * 2 * Math.PI)) / 2;
        this.ember(pen, boxes, 0.9, 6);
        this.soft(pen, boxes, 0.08 + 0.16 * breath);
        moving ||= !this.calm.matches && seconds <= 3.2;
      }
    });
    if (moving) this.wake();
  }

  /** Colours the darkness around the light, without making more or less of it. */
  private ember(pen: CanvasRenderingContext2D, boxes: readonly Box[], strength: number, wider = 32): void {
    pen.globalCompositeOperation = 'source-atop';
    pen.fillStyle = EMBER;
    this.soft(pen, boxes, strength, wider, ROUGH);
    pen.globalCompositeOperation = 'destination-out';
    pen.fillStyle = DARK;
  }

  private soft(pen: CanvasRenderingContext2D, boxes: readonly Box[], strength: number, wider = 0, edge = EDGE): void {
    if (strength <= 0) return;
    let before = 0;
    for (const { around: near, light } of edge) {
      const around = near + wider;
      // Each shape takes just as much of the darkness as the larger ones have left to do.
      pen.globalAlpha = 1 - (1 - light * strength) / (1 - before);
      before = light * strength;
      pen.beginPath();
      for (const box of boxes) {
        pen.roundRect(box.x - around, box.y - around * 0.7, box.width + around * 2, box.height + around * 1.4, 4 + around);
      }
      pen.fill();
    }
  }
}

/** The part of the line that the light has reached, in reading direction. */
function upTo(boxes: readonly Box[], share: number): Box[] {
  let left = share * boxes.reduce((sum, box) => sum + box.width, 0);
  const reached: Box[] = [];
  for (const box of boxes) {
    if (left <= 0) break;
    reached.push({ ...box, width: Math.min(box.width, left) });
    left -= box.width;
  }
  return reached;
}
