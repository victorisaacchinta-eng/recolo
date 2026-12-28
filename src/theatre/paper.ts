import { BufferGeometry, Color, ExtrudeGeometry, Group, Mesh, MeshDepthMaterial, MeshStandardMaterial, Path, RGBADepthPacking, Shape, type Texture, Vector2 } from 'three';

/** A piece on the sheet of cut-outs: where it lies, and its outlines with their holes, counted from its lower left corner. */
export interface Cut {
  at: [left: number, top: number, width: number, height: number];
  /** Where it was in the engraving, so parts of one picture fit together again. */
  from: [left: number, bottom: number];
  shapes: number[][][];
}

export interface CutSheet {
  size: [width: number, height: number];
  pieces: Record<string, Cut>;
}

/** Soft, thick paper: about a millimetre in a book of this size. */
export const THICK = 0.03;
/** Dark is not black. Whoever looks closely sees that something lies there. */
export const DARK = 0.07;
const WHITE = new Color('#fff1d6');

const points = (flat: number[]) => {
  const list: Vector2[] = [];
  for (let i = 0; i < flat.length; i += 2) list.push(new Vector2(flat[i], flat[i + 1]));
  return list;
};

/** Cuts a piece out of the sheet. The outline becomes a white edge as thick as the paper. */
export function cutOut(sheet: CutSheet, name: string, scale: number, anchor: [number, number], painted = name): BufferGeometry {
  const { at: [, , width, height], shapes } = sheet.pieces[name]!;
  const [left, top, wide, high] = sheet.pieces[painted]!.at;
  const uv = (vertices: number[], corners: number[]) =>
    corners.map((i) => {
      const x = left + (vertices[i * 3]! / width) * wide;
      const y = top + high - (vertices[i * 3 + 1]! / height) * high;
      return new Vector2(x / sheet.size[0], 1 - y / sheet.size[1]);
    });
  const geometry = new ExtrudeGeometry(
    shapes.map(([outline, ...holes]) => {
      const shape = new Shape(points(outline!));
      shape.holes.push(...holes.map((hole) => new Path(points(hole))));
      return shape;
    }),
    {
      depth: THICK / scale,
      bevelEnabled: false,
      UVGenerator: {
        generateTopUV: (_: ExtrudeGeometry, v: number[], a: number, b: number, c: number) => uv(v, [a, b, c]),
        generateSideWallUV: (_: ExtrudeGeometry, v: number[], a: number, b: number, c: number, d: number) => uv(v, [a, b, c, d]),
      },
    },
  );
  geometry.translate(-width * anchor[0], -height * anchor[1], -THICK / scale);
  geometry.scale(scale, scale, scale);
  return geometry;
}

export interface PaperOptions {
  name: string;
  /** Height in the world of the stage. */
  high: number;
  x?: number;
  y?: number;
  z?: number;
  /** A little turned, like something put up by hand. */
  turn?: number;
  /** The point it stands on and turns around: 0 is left or below, 1 is right or above. */
  anchor?: [number, number];
  /** How far it lies down, in radians. Positive falls to the back, negative to the front. */
  lies?: number;
  /** 1 bends like paper, 0 stays stiff like cardboard. */
  soft?: number;
  painted?: string;
}

/** One piece of paper. It lies flat on the page, and it can stand up. */
export class Paper extends Group {
  readonly hinge = new Group();
  readonly mesh: Mesh;
  /** World size of one point on the sheet. */
  readonly grain: number;
  readonly face: MeshStandardMaterial;
  readonly anchor: [number, number];
  /** 0 lies, 1 stands. */
  stands = 0;
  /** 0 is dark, 1 is in the light. */
  lit = 0;
  /** How stubborn the fold is. */
  spring = 92;
  /** How dark it is where no light falls. */
  gloom = DARK;
  private angle = 0;
  private speed = 0;
  private light = 0;
  private readonly edge: MeshStandardMaterial;
  private readonly bend = { value: 0 };
  private readonly lies: number;
  private readonly soft: number;

  constructor(sheet: CutSheet, picture: Texture, { name, high, x = 0, y = 0, z = 0, turn = 0, anchor = [0.5, 0], lies = Math.PI / 2 - 0.015, soft = 1, painted }: PaperOptions) {
    super();
    this.name = name;
    this.lies = lies;
    this.soft = soft;
    this.anchor = anchor;
    this.grain = high / sheet.pieces[name]!.at[3];
    this.face = new MeshStandardMaterial({ map: picture, roughness: 0.95 });
    this.edge = new MeshStandardMaterial({ roughness: 1 });
    this.mesh = new Mesh(cutOut(sheet, name, this.grain, anchor, painted), [this.face, this.edge]);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const shadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    this.mesh.customDepthMaterial = shadow;
    for (const material of [this.face, this.edge, shadow]) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.bend = this.bend;
        shader.vertexShader = `uniform float bend;\n${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float above = max(position.y / ${high.toFixed(3)}, 0.0);
          transformed.z += bend * above * above;
          transformed.y -= abs(bend) * above * above * 0.3;`,
        );
      };
      material.customProgramCacheKey = () => `paper ${high.toFixed(3)}`;
    }
    this.hinge.add(this.mesh);
    this.add(this.hinge);
    this.position.set(x, y + 0.015, z);
    this.rotation.y = turn;
    this.show();
  }

  /** Puts it where it belongs, at once. */
  settle(): void {
    this.angle = this.stands;
    this.light = this.lit;
    this.speed = this.bend.value = 0;
    this.show();
  }

  /** @returns whether it still moves */
  step(seconds: number): boolean {
    this.speed += ((this.stands - this.angle) * this.spring - this.speed * 8.5) * seconds;
    this.angle += this.speed * seconds;
    if (this.angle < 0) {
      // It cannot fall through the page.
      this.angle = 0;
      this.speed *= -0.2;
    }
    this.bend.value += (-this.speed * 0.075 * this.soft - this.bend.value) * Math.min(1, seconds * 13);
    this.light += (this.lit - this.light) * Math.min(1, seconds * 4.5);
    this.show();
    return Math.abs(this.speed) > 0.003 || Math.abs(this.stands - this.angle) > 0.002 || Math.abs(this.lit - this.light) > 0.005;
  }

  /** A breath of air, or something that touches it. */
  nudge(speed: number): void {
    this.speed += speed;
  }

  private show(): void {
    this.hinge.rotation.x = -(1 - this.angle) * this.lies;
    const value = this.gloom + (1 - this.gloom) * this.light;
    this.face.color.setScalar(value);
    this.edge.color.copy(WHITE).multiplyScalar(value);
  }
}
