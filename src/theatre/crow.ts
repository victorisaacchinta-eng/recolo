import { Plane, Vector3 } from 'three';
import { falls, leaves, type Play, smooth } from './theatre.js';
import type { Paper } from './paper.js';

/** Up and down again, once. */
const once = (t: number) => Math.sin(t * Math.PI);

/**
 * The Crow and the Pitcher. Seven lines, seven scenes. People remember in any
 * order, so each scene brings what it needs, and each leaves something behind
 * that only it can bring: without that line, that piece stays flat and dark.
 */
export const crow: Play = ({ paper, part, after, move, follow, scenery, sound }) => {
  const sun = paper({ name: 'sun', high: 1.75, x: -2.05, z: -1.8, anchor: [0.5, 0.5] });
  const house = paper({ name: 'house', high: 2.05, x: -0.35, z: -1.35, turn: 0.1 });
  const tree = paper({ name: 'tree', high: 3.35, x: 2.2, z: -1.55, turn: -0.1, anchor: [0.33, 0] });
  const fence = paper({ name: 'fence', high: 0.6, x: -1.0, z: -0.45, turn: 0.06 });
  for (const one of [sun, house, tree, fence]) scenery.push({ paper: one, x: one.position.x });

  // The pitcher has a window. Behind it are the inside, the pebbles and the water.
  const pitcher = paper({ name: 'pitcher', high: 2.5, x: 1.35, z: 0.45, turn: -0.1, soft: 0.25 });
  const inside = part(pitcher, 'inside', -0.17);
  const flap = part(pitcher, 'flap', 0.006, { lies: -2.05, soft: 0.5 });
  const floor = inside.position.y + 0.06;
  const water = part(pitcher, 'water', -0.045, { high: 1.12 });
  for (const one of [inside, flap, water]) one.stands = 1;
  water.visible = false;
  water.mesh.castShadow = water.mesh.receiveShadow = false;
  // What lies in the water can still be seen.
  water.face.transparent = true;
  water.face.opacity = 0.64;
  water.position.x = inside.position.x;
  // Below the window there is no water to be seen, and none beside the narrow waist of the pitcher.
  const waist = (toRight: number, x: number, y: number) => {
    const inwards = new Vector3(toRight, 0.68, 0).normalize();
    return new Plane(inwards, -inwards.dot(new Vector3(pitcher.position.x + x, y, 0)));
  };
  water.face.clippingPlanes = [new Plane(new Vector3(0, 1, 0), -floor), waist(1, -0.5, 0.83), waist(-1, 0.3, 0.83)];
  const level = { now: 0, wave: 0 };
  const pour = (to: number, lasts: number, then?: () => void) => {
    const from = level.now;
    water.visible = true;
    water.lit = 1;
    move(lasts, (t) => (level.now = from + (to - from) * t), smooth, then);
  };
  const stones = [
    [-0.2, 0.0], [0.03, -0.03], [0.23, 0.02], [-0.1, 0.13], [0.13, 0.13], [0.01, 0.26],
  ].map(([x, y], i) => {
    const stone = part(pitcher, `pebble-${(i % 4) + 1}`, -0.1 - (i % 2) * 0.02);
    stone.stands = 1;
    stone.scale.setScalar(0.86);
    stone.mesh.receiveShadow = false;
    stone.visible = false;
    return { stone, home: new Vector3(inside.position.x + x!, inside.position.y + 0.1 + y!, stone.position.z) };
  });

  // One crow, in three poses.
  const standing = paper({ name: 'crow', high: 2.15, x: -1.6, z: 0.9, turn: 0.05, anchor: [0.6, 0] });
  const strip = paper({ name: 'strip', high: 1.35, x: 0.14, z: 0.2 });
  const bending = paper({ name: 'crow-bends', high: 1.75, x: 0.08, z: 0.3, anchor: [0.42, 0] });
  strip.visible = bending.visible = false;
  const flying = paper({ name: 'fly', high: 1.2, x: 2.15, z: 1.35, turn: 0.35, anchor: [0.6, 0.55], soft: 0.3 });
  const near = part(flying, 'near', 0.02, { anchor: [0.86, 0.45] });
  const far = part(flying, 'far', -0.04, { anchor: [0.85, 0.05] });
  near.stands = far.stands = 1;
  const nearAxis = new Vector3(-0.88, -0.47, 0).normalize();
  const farAxis = new Vector3(-1, -0.06, 0).normalize();
  const beat = (angle: number) => {
    near.quaternion.setFromAxisAngle(nearAxis, -0.25 - angle * 0.95);
    near.rotateZ(angle * 0.28);
    far.quaternion.setFromAxisAngle(farAxis, 0.12 + angle * 1.05);
  };
  beat(0);

  const feathers = [
    { x: 0.05, z: 1.1, turn: 0.4, from: [0.4, 2.1] },
    { x: 0.5, z: 1.5, turn: -0.3, from: [0.8, 2.4] },
  ].map(({ from, ...where }) => ({ from, ...where, feather: paper({ name: 'feather', high: 0.34, anchor: [0.1, 0.1], soft: 0.4, ...where }) }));

  let away = false;
  const put = (...pieces: Paper[]) => {
    for (const piece of pieces) {
      if (!piece.stands) sound('paper');
      piece.visible = true;
      piece.stands = piece.lit = 1;
    }
  };
  /** The crow is on the ground for this scene, even if it flew away before. */
  const land = () => put(standing);
  const back = () => {
    if (!away) return put(standing);
    standing.stands = 0;
    after(0.6, () => (standing.visible = !away));
  };
  const bringPitcher = () => {
    put(pitcher);
    inside.lit = flap.lit = 1;
  };
  const open = () => {
    if (flap.stands) sound('paper');
    flap.stands = 0;
  };
  /** The other pose comes up while this one folds away. */
  const bend = (x: number, y: number, z: number, rises: number, then: () => void) => {
    standing.stands = 0;
    bending.visible = true;
    bending.position.set(x, 0.02, z);
    bending.rotation.z = 0;
    put(bending);
    if (!y) return after(rises, then);
    strip.visible = true;
    put(strip);
    strip.position.y = -strip.mesh.scale.y * 1.35;
    move(rises, (t) => {
      bending.position.y = 0.02 + y * t;
      strip.position.y = 0.015 + y * (t - 1);
    }, leaves, then);
  };
  const unbend = () => {
    const from = bending.position.y;
    move(0.55, (t) => {
      bending.position.y = from * (1 - t);
      if (strip.visible) strip.position.y = 0.015 - from * t;
    }, smooth, () => {
      strip.visible = false;
      strip.stands = 0;
    });
    after(0.25, () => (bending.stands = 0));
    after(0.75, () => (bending.visible = false));
  };
  const dip = (deep: number, lasts: number, then?: () => void) => move(lasts, (t) => (bending.rotation.z = -deep * once(t)), smooth, then);

  return {
    lines: [
      // It was a hot day, and a thirsty crow had found no water since morning.
      () => {
        put(sun);
        follow(-2, 2.6, -2);
        move(1.1, (t) => (sun.position.y = 0.02 + 3.05 * t), leaves);
        move(1.6, (t) => (sun.hinge.rotation.z = (1 - t) * -1.4), leaves);
        after(0.5, () => {
          if (!away) land();
          follow(-1.6, 1, 0.9);
        });
        return 1.5;
      },
      // At last it saw a tall pitcher beside an empty house.
      () => {
        put(house);
        follow(-0.4, 0.9, -1.3);
        after(0.14, () => put(tree));
        after(0.3, () => put(fence));
        after(0.7, () => {
          bringPitcher();
          follow(1.35, 1.1, 0.4);
        });
        return 1.9;
      },
      // There was a little water at the bottom, but the crow could not reach it.
      () => {
        bringPitcher();
        after(0.3, open);
        after(0.5, () => {
          if (level.now < 0.3) pour(0.3, 0.6);
          follow(1.3, 1, 0.4);
        });
        after(0.5, () =>
          bend(0.06, 1.02, 0.3, 0.7, () => {
            follow(1, 2.2, 0.3);
            // It stretches as far as it can, and once more. The water is too deep.
            dip(0.2, 0.7, () => dip(0.26, 0.85, () => {
              unbend();
              after(0.3, back);
            }));
          }));
        return 3.6;
      },
      // It pushed the pitcher with all its strength, but the pitcher was too heavy to tip over.
      () => {
        bringPitcher();
        follow(0.8, 1.1, 0.5);
        after(0.3, () =>
          bend(-0.5, 0, 0.62, 0.45, () => {
            const push = (times: number) => {
              move(0.52, (t) => {
                const s = once(t);
                bending.position.x = -0.5 + 0.3 * s;
                bending.rotation.z = -0.1 * s;
                pitcher.rotation.z = -0.075 * Math.max(0, s - 0.35);
              }, smooth, () => {
                sound('knock');
                if (times > 1) push(times - 1);
                else {
                  unbend();
                  after(0.3, back);
                }
              });
            };
            push(3);
          }));
        feathers.forEach(({ feather, x, z, turn, from }, i) =>
          after(1.2 + i * 0.5, () => {
            feather.stands = feather.lit = 1;
            move(1.5, (t) => {
              feather.position.set(from[0]! + (x - from[0]!) * t + Math.sin(t * 9) * 0.22 * (1 - t), 0.03 + (from[1]! - 0.03) * (1 - t), z);
              feather.rotation.set(0, turn, Math.sin(t * 9 + 1) * 0.6 * (1 - t) + 0.12);
            }, (t) => t);
          }));
        return 3.4;
      },
      // Then the crow picked up a pebble and dropped it in, and then another, and another.
      () => {
        land();
        bringPitcher();
        after(0.35, open);
        let begins = 0.75;
        stones.forEach(({ stone, home }, i) => {
          after(begins, () => {
            stone.visible = true;
            stone.lit = 1;
            standing.nudge(-0.7);
            follow(0.7, 1.7, 0.4);
            const from = new Vector3(-1.05, 1.5, 0.3);
            const mouth = new Vector3(-0.2, 2.62, -0.05);
            move(0.34, (t) => {
              stone.position.lerpVectors(from, mouth, t).y += Math.sin(t * Math.PI) * 0.45;
              stone.rotation.z = t * 5;
            }, smooth, () => {
              move(0.3, (t) => {
                stone.position.lerpVectors(mouth, home, t);
                stone.rotation.z = 5 + t * (1.3 + i);
              }, falls, () => {
                sound('pebble');
                pitcher.nudge(i % 2 ? 0.35 : -0.35);
                level.wave = 1;
              });
            });
          });
          begins += 0.46 - i * 0.03;
        });
        after(begins + 0.6, back);
        return begins + 0.5;
      },
      // Slowly the water came up.
      () => {
        bringPitcher();
        after(0.2, open);
        after(0.5, () => {
          sound('water');
          follow(1.35, 1.2, 0.4);
          level.wave = 1;
          pour(1, 2.2);
        });
        return 2.4;
      },
      // When it reached the top, the crow drank and flew away.
      () => {
        bringPitcher();
        bend(0.06, 1.02, 0.3, 0.6, () => {
          follow(1, 2.2, 0.3);
          const drink = (times: number) => dip(0.17, 0.36, () => {
            sound('drop');
            if (times > 1) drink(times - 1);
            else {
              unbend();
              fly();
            }
          });
          drink(3);
        });
        const fly = () => {
          away = true;
          back();
          put(flying);
          near.lit = far.lit = 1;
          follow(1, 3, 0.5);
          sound('wings');
          const from = new Vector3(2.15, 0.5, 1.35);
          const over = new Vector3(-0.6, 2.3, 1.9);
          const home = new Vector3(0.62, 3.72, -0.55);
          const a = new Vector3();
          const b = new Vector3();
          move(2.4, (t) => {
            flying.position.copy(a.lerpVectors(from, over, t).lerp(b.lerpVectors(over, home, t), t));
            flying.rotation.set(0, 0.35 * (1 - t) - 0.12 * t, 0.35 * once(t) - 0.04 * t);
            beat(Math.sin(t * 34) * (1 - t * 0.55));
          }, smooth, () => {
            // A last beat, then it hangs there with its wings open.
            move(1.6, (t) => {
              beat(Math.sin(34 + t * 9) * 0.45 * (1 - t));
              flying.rotation.z = -0.04 + Math.sin(t * 8) * 0.05 * (1 - t);
            }, (t) => t);
          });
        };
        return 3.8;
      },
    ],
    tick: (seconds, now) => {
      if (!water.visible) return;
      level.wave = Math.max(0, level.wave - seconds * 0.6);
      water.position.y = floor - 1.12 + level.now * 1.0 + Math.sin(now * 7) * 0.018 * level.wave;
    },
  };
};
