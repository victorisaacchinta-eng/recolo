import {
  AmbientLight, BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, SpotLight, SRGBColorSpace,
  type Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { crow } from './crow.js';
import { type CutSheet, Paper, type PaperOptions } from './paper.js';

/** The page of the book that lies in front of you, and the one that stands behind it. */
export const PAGE = { wide: 6.7, front: 2.0, fold: -2.0, high: 4.3 };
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

export type Play = (stage: Theatre) => { lines: (() => void)[]; tick?(seconds: number, now: number): void };
const PLAYS: Record<string, Play> = { crow };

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
  private lampNow = 0;
  private spotNow = 0;
  private spotTo = 0;
  private busy = 0;
  /** Where the viewer leans, -1 to 1. */
  private lean = { x: 0, y: 0, toX: 0, toY: 0 };
  private eye = { x: 0, y: 6.4, z: 18.5 };

  constructor(readonly canvas: HTMLCanvasElement, readonly sheet: CutSheet, readonly picture: Texture, pages: Texture, name: string, calm: boolean) {
    this.calm = calm;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.picture.colorSpace = pages.colorSpace = SRGBColorSpace;
    this.picture.anisotropy = 4;

    this.page = new MeshStandardMaterial({ map: pages, roughness: 1 });
    const page = (this.sheetOfPaper = new Mesh(new PlaneGeometry(1, 1, 1, 72), this.page));
    page.receiveShadow = true;
    page.frustumCulled = false;
    const block = new Mesh(new BoxGeometry(PAGE.wide - 0.05, 0.22, PAGE.front - PAGE.fold - 0.1), new MeshStandardMaterial({ color: '#cdb48c', roughness: 1 }));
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

    this.build = () => PLAYS[name]!(this);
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
    this.lit = [];
    this.scenery.length = 0;
    this.play = this.build();
    for (const paper of this.papers) paper.settle();
    this.spread();
    this.step(0);
    this.wake();
  }

  /** The back page stands up. */
  unfold(then: () => void): void {
    if (this.calm) return then();
    this.stood = 0;
    this.shapePage();
    this.move(1.15, (t) => {
      this.stood = t;
      this.shapePage();
    }, (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2, then);
  }

  private shapePage(): void {
    layPage(this.sheetOfPaper.geometry, this.wide, this.stood);
    this.block.scale.x = this.wide / PAGE.wide;
  }

  /** On a wide screen the scenery has more room. What belongs together stays together. */
  readonly scenery: { paper: Paper; x: number }[] = [];
  private spread(): void {
    const share = 1 + (this.wide / PAGE.wide - 1) * 0.8;
    for (const { paper, x } of this.scenery) paper.position.x = x * share;
  }

  static async open(canvas: HTMLCanvasElement, name: string, calm: boolean): Promise<Theatre> {
    const load = new TextureLoader();
    const [sheet, picture, pages] = await Promise.all([
      fetch(`/theatre/${name}.json`).then((reply) => reply.json() as Promise<CutSheet>),
      load.loadAsync(`/theatre/${name}.webp`),
      load.loadAsync('/theatre/pages.webp'),
    ]);
    return new Theatre(canvas, sheet, picture, pages, name, calm);
  }

  /* What a play can use */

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
    paper.position.set((from[0] + at[2] / 2 - whole.from[0] - whole.at[2] / 2) * of.grain, (whole.from[1] - from[1]) * of.grain, deep);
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
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(wide, high, false);
    this.camera.aspect = wide / high;
    this.wide = Math.max(PAGE.wide, (5.5 * wide) / high / overhang);
    this.shapePage();
    this.spread();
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
    fresh.forEach((line, i) => {
      if (quiet || this.calm) this.play?.lines[line]?.();
      else this.after(0.25 + i * 1.5, () => this.play?.lines[line]?.());
    });
    if (fresh.length && (quiet || this.calm)) this.finish();
    this.wake();
  }

  /** Everything that still has to happen has happened. */
  finish(): void {
    for (let i = 0; this.moves.length && i < 400; i++) {
      this.now += 0.1;
      this.stepMoves();
    }
    for (const paper of this.papers) paper.settle();
    this.spotTo = this.spotNow = 0;
    this.wake();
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
    const seconds = Math.min(0.05, Math.max(0.001, (time - this.last) / 1000));
    this.last = time;
    this.frame = this.step(seconds) ? requestAnimationFrame(this.draw) : 0;
    this.renderer.render(this.scene, this.camera);
  };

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

  /** @returns whether anything still moves */
  private step(seconds: number): boolean {
    this.now += seconds;
    this.stepMoves();
    let moving = this.moves.length > 0;
    // Two small steps are calmer than one large one.
    for (const paper of this.papers) moving = [0, 1].map(() => paper.step(seconds / 2)).some(Boolean) || moving;
    this.play?.tick?.(seconds, this.now);

    // Every line gives the lamp a little of its light back.
    const share = this.lit.filter(Boolean).length / Math.max(1, this.lit.length);
    const lampTo = 3.6 + 1.6 * share;
    const spotTo = this.now < this.busy ? this.spotTo : 0;
    this.lampNow += (lampTo - this.lampNow) * Math.min(1, seconds * 2.2);
    this.spotNow += (spotTo - this.spotNow) * Math.min(1, seconds * 5);
    this.lamp.intensity = this.lampNow;
    this.spot.intensity = this.spotNow * 2.2;
    this.spot.target.position.lerp(this.aim, Math.min(1, seconds * 6));
    this.page.color.setScalar(0.13 + 0.72 * share ** 1.15);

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
