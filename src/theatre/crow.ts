import { Vector3 } from 'three';
import { falls, leaves, type Play, smooth } from './theatre.js';
import type { Paper } from './paper.js';

/**
 * The Crow and the Pitcher. Seven lines, seven things that happen on the
 * stage. Each of them works alone, because people remember in any order.
 */
export const crow: Play = ({ paper, part, after, move, follow, scenery }) => {
  const sun = paper({ name: 'sun', high: 1.75, x: -2.05, z: -1.8, anchor: [0.5, 0.5] });
  const house = paper({ name: 'house', high: 2.05, x: -0.35, z: -1.35, turn: 0.1 });
  const tree = paper({ name: 'tree', high: 3.35, x: 2.2, z: -1.55, turn: -0.1, anchor: [0.33, 0] });
  const fence = paper({ name: 'fence', high: 0.6, x: -1.0, z: -0.45, turn: 0.06 });

  for (const one of [sun, house, tree, fence]) scenery.push({ paper: one, x: one.position.x });

  const pitcher = paper({ name: 'pitcher', high: 2.5, x: 1.35, z: 0.45, turn: -0.1, soft: 0.25 });
  const inside = part(pitcher, 'inside', -0.17);
  const flap = part(pitcher, 'flap', 0.006, { lies: -2.05, soft: 0.5 });
  for (const one of [inside, flap]) one.stands = 1;
  const stones = [
    [-0.2, 0.05], [0.02, 0.02], [0.22, 0.06], [-0.1, 0.17], [0.12, 0.18], [0, 0.31],
  ].map(([x, y], i) => {
    const stone = part(pitcher, `pebble-${(i % 4) + 1}`, -0.07);
    stone.stands = 1;
    stone.scale.setScalar(0.86);
    const home = new Vector3(inside.position.x + x!, inside.position.y + 0.1 + y!, -0.07);
    stone.visible = false;
    return { stone, home };
  });

  const standing = paper({ name: 'crow', high: 2.15, x: -1.6, z: 0.9, turn: 0.05, anchor: [0.6, 0] });

  const put = (...pieces: Paper[]) => {
    for (const piece of pieces) piece.stands = piece.lit = 1;
  };

  return {
    lines: [
      // It was a hot day, and a thirsty crow had found no water since morning.
      () => {
        put(sun);
        follow(-2, 2.6, -2);
        move(1.1, (t) => (sun.position.y = 0.02 + 3.05 * t), leaves);
        move(1.6, (t) => (sun.hinge.rotation.z = (1 - t) * -1.4), leaves);
        after(0.5, () => {
          put(standing);
          follow(-1.6, 1, 0.9);
        });
      },
      // At last it saw a tall pitcher beside an empty house.
      () => {
        put(house);
        follow(-0.4, 0.9, -1.3);
        after(0.14, () => put(tree));
        after(0.3, () => put(fence));
        after(0.7, () => {
          put(pitcher);
          inside.lit = flap.lit = 1;
          follow(1.35, 1.1, 0.4);
        });
      },
      () => undefined,
      () => undefined,
      // Then the crow picked up a pebble and dropped it in, and then another, and another.
      () => {
        after(0.1, () => (flap.stands = 0));
        let begins = 0.5;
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
              }, falls, () => pitcher.nudge(i % 2 ? 0.35 : -0.35));
            });
          });
          begins += 0.46 - i * 0.03;
        });
      },
      () => undefined,
      () => undefined,
    ],
  };
};
