import { leaves, type Play, smooth } from './theatre.js';
import type { Paper } from './paper.js';

const once = (t: number) => Math.sin(t * Math.PI);
const evenly = (t: number) => t;

/**
 * How far away is the storm? The storm is on the left, somebody is listening
 * on the right. Light is the hare and sound is the tortoise, both run from the
 * storm to the listener.
 */
export const storm: Play = ({ paper, after, move, follow, scenery, sound }) => {
  const cloud = paper({ name: 'cloud', high: 1.5, x: -1.0, z: -1.5, anchor: [0.5, 0.5] });
  const heap = paper({ name: 'heap', high: 1.25, x: 2.3, z: -1.8, anchor: [0.5, 0.5] });
  const bolt = paper({ name: 'bolt', high: 3.05, x: -2.15, z: -1.2, anchor: [0.04, 0], soft: 0.4 });
  bolt.spring = 420;
  bolt.face.emissive.set('#ffe9a8');
  bolt.face.emissiveIntensity = 0;

  const rings = [0.7, 1.15, 1.6].map((radius, i) => {
    const ring = paper({ name: 'ring', high: radius * 2, x: -1.8, y: 1.6, z: -1.78 + i * 0.03, anchor: [0.5, 0.5], soft: 0 });
    ring.stands = 1;
    ring.visible = false;
    return ring;
  });
  const winds = [-1, 1].map((side) => {
    const wind = paper({ name: 'wind', high: 1.12, x: -1.8 + side * 1.22, z: -0.75, anchor: [0.55, 0.4] });
    // The same face, cut out once more and turned round.
    if (side > 0) wind.hinge.scale.x = -1;
    return { wind, side };
  });

  const hare = paper({ name: 'hare', high: 1.0, x: -1.6, z: 0.95, soft: 0.5 });
  const tortoise = paper({ name: 'tortoise', high: 0.7, x: -2.1, z: 1.4, soft: 0.3 });

  const cards = [-1.2, -0.5, 0.2].map((x, i) => paper({ name: `n${i + 1}`, high: 0.95, x, z: -0.1, turn: (i - 1) * -0.08 }));
  const sign = paper({ name: 'km', high: 1.4, x: 1.0, z: -0.05, turn: -0.06 });

  const traveller = paper({ name: 'traveller', high: 2.35, x: 2.35, z: 0.35, turn: -0.12 });
  // In the engravings all three look the other way.
  for (const one of [hare, tortoise, traveller]) one.hinge.scale.x = -1;
  // Three seconds are one kilometre, six are two.
  const slip = paper({ name: 'slip', high: 1.2, x: 1.4, z: -0.95, turn: -0.08, anchor: [0.5, 1], soft: 0.4 });
  // Nothing that is written can be read before it was told.
  for (const one of [...cards, sign, slip]) one.visible = false;
  for (const one of [heap, traveller]) scenery.push({ paper: one, x: one.position.x });

  const put = (...pieces: Paper[]) => {
    for (const piece of pieces) {
      if (!piece.stands) sound('paper');
      piece.visible = true;
      piece.stands = piece.lit = 1;
    }
  };
  /** Light and dark again within a moment, and once more weaker. */
  const flash = () => {
    sound('flash');
    move(0.75, (t) => {
      const light = t < 0.16 ? 1 : t < 0.26 ? 0.12 : t < 0.42 ? 0.85 : Math.max(0, 0.6 * (1 - (t - 0.42) / 0.5));
      bolt.face.emissiveIntensity = light * 0.85;
      follow(-1.8, 1.7, -1.2, 0.4 + light * 3.4);
    }, evenly, () => {
      bolt.face.emissiveIntensity = 0.12;
      follow(-1.8, 1.7, -1.2, 0.6);
    });
  };
  let walked = 0;
  /** The tortoise never hurries. */
  const walk = (to: number, lasts: number, then?: () => void) => {
    const from = walked;
    walked = Math.max(walked, to);
    move(lasts, (t) => {
      tortoise.position.x = -2.1 + from + (walked - from) * t;
      tortoise.rotation.z = Math.sin(t * lasts * 7) * 0.045;
    }, evenly, then);
  };

  return {
    lines: [
      // Lightning is a giant spark that jumps through the sky.
      () => {
        put(cloud, heap);
        follow(-1.2, 3, -1.5);
        move(1, (t) => {
          cloud.position.y = 0.02 + 3.42 * t;
          heap.position.y = 0.02 + 3.3 * t;
        }, leaves);
        after(0.95, () => {
          put(bolt);
          flash();
        });
        return 2.1;
      },
      // It heats the air so fast that the air bursts outward, and that burst is the sound we call thunder.
      () => {
        if (bolt.lit) flash();
        after(0.15, () => {
          sound('thunder');
          cloud.nudge(2.2);
          heap.nudge(1.6);
          rings.forEach((ring, i) =>
            after(i * 0.16, () => {
              ring.visible = true;
              ring.lit = 1;
              move(0.75, (t) => {
                ring.scale.setScalar(0.06 + 0.94 * t);
                ring.rotation.z = (1 - t) * (i % 2 ? 0.6 : -0.6);
              }, leaves);
            }));
        });
        for (const { wind, side } of winds) {
          const home = wind.position.x;
          after(0.3, () => {
            put(wind);
            move(0.85, (t) => {
              wind.position.x = -1.8 + (home + 1.8) * t;
              wind.position.y = 0.02 + 1.6 * t;
              wind.rotation.z = side * -0.55 * (1 - t);
            }, leaves, () =>
              // Two more puffs.
              move(1.3, (t) => wind.scale.setScalar(1 + 0.07 * Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t)), evenly));
          });
        }
        return 2.4;
      },
      // We see the flash first, because light is much faster than sound.
      () => {
        if (bolt.lit) flash();
        put(tortoise);
        hare.position.x = -2.6;
        put(hare);
        after(0.55, () => {
          walk(0.32, 1.2);
          sound('run');
          move(0.62, (t) => {
            hare.position.x = -2.6 + 3.9 * t;
            hare.position.y = 0.02 + 0.34 * once((t * 2) % 1);
            hare.rotation.z = -0.14 * Math.cos(t * Math.PI * 4);
            follow(hare.position.x, 0.6, 1);
          }, evenly, () => {
            hare.position.y = 0.02;
            hare.rotation.z = 0;
            hare.nudge(1.4);
          });
        });
        after(1.7, () => follow(-1.8, 0.5, 1.4));
        return 2.3;
      },
      // Sound needs about three seconds to travel one kilometre.
      () => {
        put(tortoise);
        follow(-1.2, 0.6, 0.8);
        // Three real seconds.
        cards.forEach((card, i) =>
          after(0.35 + i, () => {
            put(card);
            sound('tick');
            follow(card.position.x, 0.6, 0.6);
            walk(0.85 + i * 0.68, 0.95);
          }));
        after(3.4, () => {
          put(sign);
          sound('knock');
          follow(1, 0.8, 0.2);
        });
        return 4;
      },
      // So count the seconds between the flash and the thunder, and you know how far away the storm is.
      () => {
        put(traveller);
        follow(2.3, 1.2, 0.4);
        after(0.4, () => {
          if (bolt.lit) flash();
          put(slip);
          move(0.9, (t) => {
            slip.position.y = 0.02 + 3.02 * t;
            slip.scale.y = 0.12 + 0.88 * t;
          }, smooth, () => {
            follow(1.4, 2.2, -0.6);
            traveller.nudge(0.9);
          });
        });
        return 2.6;
      },
    ],
  };
};
