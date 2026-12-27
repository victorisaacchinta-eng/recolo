import {
  AmbientLight, BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, SpotLight, SRGBColorSpace,
  type Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { alice } from './alice.js';
import { crow } from './crow.js';
import { storm } from './storm.js';
import { fontOf, printWords, spelled } from './words.js';

export { wordsOf } from './words.js';
import { type CutSheet, DARK, Paper, type PaperOptions } from './paper.js';

/** The page of the book that lies in front of you, and the one that stands behind it. */
export const PAGE = { wide: 6.7, front: 2.0, fold: -2.0, high: 4.3 };
/** The cut-outs. Their addresses change when they change, so an old piece never meets a new one. */
const ART = import.meta.glob<string>('./art/*', { query: '?url', import: 'default', eager: true });
const art = (file: string) => ART[`./art/${file}`]!;

/** Sharper than this nobody sees, and on slow devices less is enough. */
const RATIOS = [2, 1.4, 1, 0.7];
const LAMP = new Color('#ffce8f');

export type Ease = (t: number) => number;
export const smooth: Ease = (t) => t * t * (3 - 2 * t);
export const leaves: Ease = (t) => 1 - (1 - t) ** 3;
export const falls: Ease = (t) => t * t;

interface Move {
  start: number;
  lasts: number;
  ease: Ease;
  go(t: number): void;
  then?: (() => void) | undefined;
}

export type Sound = 'paper' | 'pebble' | 'water' | 'knock' | 'drop' | 'wings' | 'flash' | 'thunder' | 'run' | 'tick';

/** What happens for each line. Says after how many seconds the next line may begin. */
export type Play = (stage: Theatre) => { lines: (() => number)[]; tick?(seconds: number, now: number): void };
const PLAYS: Record<string, Play> = { crow, storm, alice };
/** Alice sits under the same evening sky as the crow. */
const SKY: Record<string, string> = { alice: 'crow' };

/**
 * A book that opens as a stage. Every line that is remembered makes its piece
 * of paper stand up. Nothing is drawn while nothing moves.
 */
export class Theatre {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(30, 1.4, 0.5, 40);
  readonly world = new Group();
  readonly papers: Paper[] = [];
  readonly calm: boolean;
  private readonly renderer: WebGLRenderer;
  private readonly lamp = new SpotLight(LAMP, 0, 0, 0.46, 0.9, 0);
  private readonly spot = new SpotLight('#ffdcae', 0, 0, 0.13, 0.9, 0);
  private readonly aim = new Vector3(0, 1, 0);
  private play: ReturnType<Play> | undefined;
  private readonly page: MeshStandardMaterial;
  private readonly sheetOfPaper: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly block: Mesh;
  /** How far the back page has come up, and how wide the pages are. */
  private stood = 1;
  private wide = PAGE.wide;
  private moves: Move[] = [];
  private lit: boolean[] = [];
  private frame = 0;
  private last = 0;
  private now = 0;
  private readonly queue: number[] = [];
  private hushed = false;
  private lampOn = 0;
  private brightness = 0.13;
  private gloom = DARK;
  private wanted: { then?: (() => void) | undefined } | undefined;
  private ends: (() => void) | undefined;
  private hurry = 1;
  private size: [number, number, number] | undefined;
  private large = false;
  private slow = 0;
  private level = 0;
  /** After every picture that was drawn. */
  onFrame: (() => void) | undefined;
  private freeAt = 0;
  private lampNow = 0;
  private spotNow = 0;
  private spotTo = 0;
  private busy = 0;
  /** Where the viewer leans, -1 to 1. */
  private lean = { x: 0, y: 0, toX: 0, toY: 0 };
  private eye = { x: 0, y: 6.4, z: 18.5 };

  constructor(readonly canvas: HTMLCanvasElement, readonly sheet: CutSheet, readonly picture: Texture, pages: Texture, play: Play, calm: boolean, readonly lines: number) {
    this.calm = calm;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.picture.colorSpace = pages.colorSpace = SRGBColorSpace;
    this.picture.anisotropy = 4;

    this.page = new MeshStandardMaterial({ map: pages, roughness: 1 });
    const page = (this.sheetOfPaper = new Mesh(new PlaneGeometry(1, 1, 1, 72), this.page));
    page.receiveShadow = true;
    page.frustumCulled = false;
    const block = new Mesh(new BoxGeometry(PAGE.wide - 0.05, 0.22, PAGE.front - PAGE.fold - 0.1), new MeshStandardMaterial({ color: '#3b2b1b', roughness: 1 }));
    block.position.set(0, -0.13, (PAGE.front + PAGE.fold) / 2);
    this.block = block;
    this.world.add(page, block);
    this.shapePage();

    this.lamp.position.set(-2.4, 8.2, 8.6);
    this.lamp.target.position.set(0, 1.1, -0.4);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(1024, 1024);
    this.lamp.shadow.camera.near = 5;
    this.lamp.shadow.camera.far = 20;
    this.lamp.shadow.bias = -0.0012;
    this.lamp.shadow.normalBias = 0.02;
    this.lamp.shadow.radius = 5;
    this.spot.position.set(1.2, 7.5, 11);
    this.scene.add(this.world, this.lamp, this.lamp.target, this.spot, this.spot.target, new AmbientLight('#8a6a48', 0.62));

    this.build = () => play(this);
    this.reset();
  }

  private readonly build: () => ReturnType<Play>;

  /** Everything lies flat again. */
  reset(): void {
    for (const paper of this.papers) {
      paper.removeFromParent();
      paper.mesh.geometry.dispose();
    }
    this.papers.length = 0;
    this.moves = [];
    this.queue.length = 0;
    this.freeAt = this.now;
    this.wanted = this.ends = undefined;
    this.hurry = 1;
    this.lit = [];
    this.scenery.length = this.placers.length = 0;
    this.play = this.build();
    for (const paper of this.papers) paper.settle();
    this.spread();
    this.step(0);
    this.wake();
  }

  /** The back page stands up. */
  unfold(): void {
    if (this.calm) return;
    this.stood = 0;
    // Nobody stands up on a page that is still moving.
    this.freeAt = this.now + 0.9;
    this.shapePage();
    this.move(1.15, (t) => {
      this.stood = t;
      this.shapePage();
    }, (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
  }

  private shapePage(): void {
    layPage(this.sheetOfPaper.geometry, this.wide, this.stood);
    this.block.scale.x = this.wide / PAGE.wide;
  }

  /** On a wide screen the scenery has more room. What belongs together stays together. */
  readonly scenery: { paper: Paper; x: number }[] = [];
  /** For a play that finds its own places. */
  readonly placers: ((wide: number) => void)[] = [];
  private spread(): void {
    const share = 1 + (this.wide / PAGE.wide - 1) * 0.8;
    for (const { paper, x } of this.scenery) paper.position.x = x * share;
    for (const place of this.placers) place(this.wide);
  }

  /** A page of somebody's own book: its words are the scenery. */
  static async spell(canvas: HTMLCanvasElement, words: string[][], calm: boolean): Promise<Theatre> {
    const [pages] = await Promise.all([new TextureLoader().loadAsync(art('pages-crow.webp')), document.fonts.load(fontOf(40), words.flat().join(' '))]);
    const { sheet, picture } = printWords(words);
    return new Theatre(canvas, sheet, picture, pages, spelled(words), calm, words.length);
  }

  static async open(canvas: HTMLCanvasElement, name: string, calm: boolean, lines: number): Promise<Theatre> {
    const load = new TextureLoader();
    const [sheet, picture, pages] = await Promise.all([
      fetch(art(`${name}.json`)).then((reply) => reply.json() as Promise<CutSheet>),
      load.loadAsync(art(`${name}.webp`)),
      load.loadAsync(art(`pages-${SKY[name] ?? name}.webp`)),
    ]);
    return new Theatre(canvas, sheet, picture, pages, PLAYS[name]!, calm, lines);
  }

  /** Who listens: the page plays the sounds. */
  onSound: (name: Sound) => void = () => undefined;

  /* What a play can use */

  readonly sound = (name: Sound): void => {
    if (!this.hushed) this.onSound(name);
  };

  readonly paper = (options: PaperOptions, on: Object3D = this.world): Paper => {
    const paper = new Paper(this.sheet, this.picture, options);
    on.add(paper);
    this.papers.push(paper);
    return paper;
  };

  /** Another part of the same engraving, exactly where it was. */
  readonly part = (of: Paper, name: string, deep: number, options: Partial<PaperOptions> = {}): Paper => {
    const whole = this.sheet.pieces[of.name]!;
    const { at, from } = this.sheet.pieces[name]!;
    const paper = this.paper({ name, high: at[3] * of.grain, anchor: [0.5, 0], soft: 0, ...options }, of.hinge);
    paper.position.set(
      (from[0] + at[2] * paper.anchor[0] - whole.from[0] - whole.at[2] * of.anchor[0]) * of.grain,
      (whole.from[1] - from[1] + at[3] * paper.anchor[1] - whole.at[3] * of.anchor[1]) * of.grain,
      deep,
    );
    return paper;
  };

  readonly after = (seconds: number, then: () => void): void => this.move(seconds, () => undefined, smooth, then);

  readonly move = (lasts: number, go: (t: number) => void, ease: Ease = smooth, then?: () => void): void => {
    this.moves.push({ start: this.now, lasts, ease, go, then });
    this.wake();
  };

  /** The second light finds what is happening. */
  readonly follow = (x: number, y: number, z: number, bright = 1): void => {
    this.aim.set(x, y, z);
    this.spotTo = bright;
    this.busy = this.now + 1.6;
  };

  /* What the page can use */

  resize(wide: number, high: number, overhang: number): void {
    this.size = [wide, high, overhang];
    if (!this.large) this.fit(wide, high, overhang, this.ratio);
  }

  private fit(wide: number, high: number, overhang: number, ratio: number): void {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(wide, high, false);
    this.camera.aspect = wide / high;
    this.wide = Math.max(PAGE.wide, (5.5 * wide) / high / overhang);
    this.shapePage();
    this.spread();
    // A wider page needs a wider light.
    this.lamp.angle = Math.atan(Math.tan(0.46) * (0.25 + (0.75 * this.wide) / PAGE.wide));
    // The front edge of the page is exactly as wide as the page of text below it, and lies exactly on top of it.
    const { y, z } = this.eye;
    const away = z - PAGE.front;
    let pitch = 0.2;
    let tanX = 0.4;
    for (let i = 0; i < 12; i++) {
      const deep = away * Math.cos(pitch) + y * Math.sin(pitch);
      tanX = ((this.wide / 2) * overhang) / deep;
      pitch = Math.atan2(y, away) - Math.atan(tanX / this.camera.aspect);
    }
    this.camera.fov = (2 * Math.atan(tanX / this.camera.aspect) * 180) / Math.PI;
    this.camera.rotation.set(-pitch, 0, 0);
    this.camera.userData.pitch = pitch;
    this.camera.updateProjectionMatrix();
    this.wake();
  }

  setLines(lit: boolean[], quiet = false): void {
    const fresh = lit.map((yes, line) => (yes && !this.lit[line] ? line : -1)).filter((line) => line >= 0);
    this.lit = [...lit];
    // One after the other, in the order of the story, however much was told in one breath.
    if (!this.queue.length) this.freeAt = Math.max(this.freeAt, this.now + 0.25);
    this.queue.push(...fresh);
    if (fresh.length && (quiet || this.calm)) this.finish();
    this.wake();
  }

  /** Everything that still has to happen has happened. */
  finish(): void {
    this.hushed = true;
    for (let i = 0; (this.moves.length || this.queue.length) && i < 900; i++) {
      this.now += 0.1;
      this.nextLine();
      this.stepMoves();
    }
    this.play?.tick?.(1, this.now);
    this.hushed = false;
    for (const paper of this.papers) paper.settle();
    this.spotTo = this.spotNow = 0;
    this.wake();
  }

  /** The lamp of the page: 0 is out, 1 is full light. */
  setLamp(lamp: number): void {
    this.lampOn = lamp;
    this.wake();
  }

  /** Everything folds down and stands up once more, from the first line to the last. */
  encore(then?: () => void, atOnce = false): void {
    if (this.calm || !this.lit.some(Boolean)) return void then?.();
    this.wanted = { then };
    if (atOnce) {
      this.finish();
      this.playAgain();
    }
    this.wake();
  }

  private playAgain(): void {
    const { then } = this.wanted!;
    this.wanted = undefined;
    const lines = this.lit;
    for (const paper of this.papers) if (paper.parent === this.world) paper.stands = paper.lit = 0;
    this.sound('paper');
    this.after(0.62, () => {
      this.reset();
      this.setLines(lines);
      this.ends = then;
      this.hurry = 1.3;
    });
  }

  /** The stage as large as a picture needs it, whatever the size of the screen. Give nothing to go back. */
  enlarge(wide?: number, high = 0, overhang = 1): void {
    if (wide) {
      this.large = true;
      this.fit(wide, high, overhang, 1);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.large = false;
    if (this.size) this.resize(...this.size);
  }

  leanTo(x: number, y: number): void {
    this.lean.toX = x;
    this.lean.toY = y;
    this.wake();
  }

  close(): void {
    cancelAnimationFrame(this.frame);
    this.frame = -1;
    this.scene.traverse((one) => {
      if (one instanceof Mesh) one.geometry.dispose();
    });
    this.renderer.dispose();
  }

  readonly wake = (): void => {
    if (this.frame === 0) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.draw);
    }
  };

  private readonly draw = (time: number): void => {
    if (this.frame === -1) return;
    const passed = Math.max(0.001, (time - this.last) / 1000);
    this.last = time;
    this.watch(passed);
    // A slow phone shows fewer pictures, but the story does not get slower.
    const seconds = Math.min(0.15, passed);
    const parts = Math.ceil(seconds / 0.05);
    let moving = false;
    for (let i = 0; i < parts; i++) moving = this.step(seconds / parts);
    this.frame = moving ? requestAnimationFrame(this.draw) : 0;
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  };

  /** Too slow for this device: a smaller picture and a simpler shadow. */
  private watch(passed: number): void {
    // One long wait is not a slow device. It was asleep, or something else was loading.
    if (passed > 0.4 || this.large) return;
    this.slow = Math.max(0, this.slow + (passed > 0.036 ? 1 : -0.5));
    if (this.slow < 16 || this.level >= RATIOS.length - 1) return;
    this.slow = 0;
    this.level += 1;
    this.lamp.shadow.mapSize.setScalar(512);
    this.lamp.shadow.map?.dispose();
    this.lamp.shadow.map = null;
    if (this.size) this.fit(...this.size, this.ratio);
  }

  private get ratio(): number {
    return Math.min(devicePixelRatio, RATIOS[this.level]!);
  }

  private stepMoves(): void {
    const { moves } = this;
    this.moves = [];
    for (const move of moves) {
      const t = move.lasts > 0 ? Math.min(1, (this.now - move.start) / move.lasts) : 1;
      move.go(move.ease(t));
      if (t < 1) this.moves.push(move);
      else move.then?.();
    }
  }

  private nextLine(): void {
    if (this.queue.length && this.now >= this.freeAt) this.freeAt = this.now + (this.play?.lines[this.queue.shift()!]?.() ?? 0);
  }

  /** @returns whether anything still moves */
  private step(seconds: number): boolean {
    // Whoever tells a lot at once does not have to wait for long.
    this.now += seconds * Math.max(this.hurry, Math.min(1.9, 1 + 0.25 * this.queue.length));
    this.nextLine();
    this.stepMoves();
    let moving = this.moves.length > 0 || this.queue.length > 0;
    if (!moving && this.wanted && this.now > this.freeAt) this.playAgain();
    else if (!moving && this.ends && this.now > this.freeAt + 1.6) {
      const then = this.ends;
      this.ends = undefined;
      this.hurry = 1;
      then();
    }
    moving ||= Boolean(this.wanted || this.ends || this.moves.length);
    // Two small steps are calmer than one large one.
    for (const paper of this.papers) moving = [0, 1].map(() => paper.step(seconds / 2)).some(Boolean) || moving;
    this.play?.tick?.(seconds, this.now);

    // Every line gives the lamp a little of its light back.
    const share = this.lit.filter(Boolean).length / Math.max(1, this.lit.length);
    const bright = Math.max(share, this.lampOn * 0.9);
    const gloomTo = DARK + this.lampOn * 0.26;
    this.gloom += (gloomTo - this.gloom) * Math.min(1, seconds * 2);
    if (Math.abs(gloomTo - this.gloom) > 0.004) moving = true;
    for (const paper of this.papers) paper.gloom = this.gloom;
    const lampTo = 3.6 + 1.6 * bright;
    const spotTo = this.now < this.busy ? this.spotTo : 0;
    this.lampNow += (lampTo - this.lampNow) * Math.min(1, seconds * 2.2);
    this.spotNow += (spotTo - this.spotNow) * Math.min(1, seconds * 5);
    this.lamp.intensity = this.lampNow;
    this.spot.intensity = this.spotNow * 2.2;
    this.spot.target.position.lerp(this.aim, Math.min(1, seconds * 6));
    this.brightness += (0.13 + 0.72 * bright ** 1.15 - this.brightness) * Math.min(1, seconds * 3);
    this.page.color.setScalar(this.brightness);

    const { lean, eye } = this;
    lean.x += (lean.toX - lean.x) * Math.min(1, seconds * 3.5);
    lean.y += (lean.toY - lean.y) * Math.min(1, seconds * 3.5);
    this.world.rotation.y = lean.x * 0.07;
    this.camera.position.set(eye.x, eye.y + lean.y * 0.25, eye.z);
    return moving || Math.abs(lampTo - this.lampNow) > 0.01 || Math.abs(spotTo - this.spotNow) > 0.01 || Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) > 0.004;
  }
}

/** One sheet of paper: it lies in front, bends in the fold and stands up behind. `stood` 0 lies flat, 1 stands. */
function layPage(geometry: PlaneGeometry, wide: number, stood: number): void {
  const { front, fold, high } = PAGE;
  const round = 0.5;
  const flat = front - fold - round;
  const curve = (round * Math.PI) / 2;
  const whole = flat + curve + high - round;
  const middle = flat + curve / 2;
  const turn = Math.max(0.001, (stood * Math.PI) / 2);
  const radius = curve / turn;
  const position = geometry.attributes.position!;
  const uv = geometry.attributes.uv!;
  const rows = position.count / 2;
  for (let row = 0; row < rows; row++) {
    const along = whole * (1 - row / (rows - 1));
    let y = 0;
    let z = front - along;
    if (along > flat) {
      const a = Math.min(turn, (along - flat) / radius);
      const rest = Math.max(0, along - flat - curve);
      y = radius * (1 - Math.cos(a)) + rest * Math.sin(turn);
      z = front - flat - radius * Math.sin(a) - rest * Math.cos(turn);
    }
    const v = along < middle ? (along / middle) * 0.5 : 0.5 + ((along - middle) / (whole - middle)) * 0.5;
    for (const side of [0, 1]) {
      position.setXYZ(row * 2 + side, (side - 0.5) * wide, y, z);
      uv.setXY(row * 2 + side, side, v);
    }
  }
  position.needsUpdate = uv.needsUpdate = true;
  geometry.computeVertexNormals();
}
