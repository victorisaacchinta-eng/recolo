import { leaves, type Play, smooth } from './theatre.js';
import type { Paper } from './paper.js';

const once = (t: number) => Math.sin(t * Math.PI);
const evenly = (t: number) => t;

/**
 * Down the Rabbit-Hole. Alice and her sister are cut from the drawing that
 * Lewis Carroll made for this very page in 1864, the Rabbit is Tenniel's.
 */
export const alice: Play = ({ paper, after, move, follow, scenery, sound, lines }) => {
  const sun = paper({ name: 'sun', high: 1.75, x: 1.5, z: -1.8, anchor: [0.5, 0.5] });
  const book = paper({ name: 'book', high: 1.55, x: -0.45, z: -1.55, turn: 0.05 });
  // The book is seen when it was told, not before.
  book.visible = false;
  const sister = paper({ name: 'sister', high: 2.45, x: -2.25, z: 0.15, turn: 0.1, soft: 0.6 });
  const girl = paper({ name: 'alice', high: 1.82, x: -0.72, z: 0.75, turn: 0.04, anchor: [0.45, 0], soft: 0.6 });
  const plant = paper({ name: 'daisies', high: 2.3, x: 2.45, z: -0.95, turn: -0.12 });
  const small = paper({ name: 'daisies', high: 1.25, x: 0.95, z: -0.75, turn: 0.1 });
  const rabbit = paper({ name: 'rabbit', high: 2.05, x: 2.15, z: 1.15, turn: -0.08, soft: 0.5 });
  // The old page ends before the daisies and the Rabbit.
  if (lines < 6) for (const one of [plant, small, rabbit]) one.visible = false;
  for (const one of [sister, plant]) scenery.push({ paper: one, x: one.position.x });

  // A daisy chain hangs from the flowers to Alice.
  const chain = Array.from({ length: 8 }, (_, i) => {
    const t = (i + 0.5) / 8;
    const daisy = paper({ name: 'daisy', high: 0.3, x: 1.95 - 2.3 * t, y: 1.85 - 0.35 * t - 0.6 * once(t), z: -0.55 + 1.05 * t, anchor: [0.5, 0.5], soft: 0 });
    daisy.stands = 1;
    daisy.visible = false;
    return daisy;
  });

  const put = (...pieces: Paper[]) => {
    for (const piece of pieces) {
      if (!piece.stands) sound('paper');
      piece.visible = true;
      piece.stands = piece.lit = 1;
    }
  };
  /** Her head gets heavy. */
  const nod = (deep: number, lasts: number, then?: () => void) => move(lasts, (t) => (girl.rotation.z = deep * once(t)), smooth, then);

  return {
    lines: [
      // Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do
      () => {
        put(girl);
        follow(-0.4, 0.8, 0.8);
        after(0.8, () => nod(-0.05, 0.7, () => nod(0.05, 0.8)));
        return 1.6;
      },
      // once or twice she had peeped into the book her sister was reading,
      () => {
        put(sister);
        follow(-2.1, 1.2, 0.2);
        // Alice looks over, once or twice.
        if (girl.lit) after(0.7, () => nod(0.09, 0.6, () => nod(0.09, 0.6)));
        return 1.8;
      },
      // but it had no pictures or conversations in it
      () => {
        put(book);
        follow(-0.45, 1.7, -1.5);
        move(0.9, (t) => {
          book.position.y = 0.02 + 1.5 * t;
          book.scale.setScalar(0.4 + 0.6 * t);
        }, leaves, () => move(1.1, (t) => (book.rotation.z = Math.sin(t * Math.PI * 3) * 0.035 * (1 - t)), evenly));
        return 1.9;
      },
      // So she was considering in her own mind, for the hot day made her feel very sleepy and stupid
      () => {
        put(sun);
        follow(1.5, 2.8, -1.8);
        move(1.1, (t) => (sun.position.y = 0.02 + 3.35 * t), leaves);
        move(2.4, (t) => (sun.hinge.rotation.z = (1 - t) * -1.4), leaves);
        if (girl.lit) after(0.9, () => {
          follow(-0.4, 0.9, 0.8);
          nod(-0.1, 1, () => nod(-0.15, 1.1));
        });
        return 2.4;
      },
      // whether the pleasure of making a daisy-chain would be worth the trouble of picking the daisies,
      () => {
        put(plant);
        follow(2.2, 1.4, -0.8);
        after(0.16, () => put(small));
        chain.forEach((daisy, i) =>
          after(0.75 + i * 0.13, () => {
            daisy.visible = true;
            daisy.lit = 1;
            if (i % 2 === 0) sound('drop');
            move(0.4, (t) => {
              daisy.scale.setScalar(t);
              daisy.rotation.z = (1 - t) * 2.5 + (i % 3) * 0.3;
            }, leaves);
            follow(daisy.position.x, daisy.position.y, daisy.position.z);
          }));
        return 2.3;
      },
      // when suddenly a White Rabbit with pink eyes ran close by her.
      () => {
        rabbit.position.x = 4.4;
        put(rabbit);
        sound('run');
        move(1.25, (t) => {
          const hop = (t * 3) % 1;
          rabbit.position.x = 4.4 - 2.85 * t;
          rabbit.position.y = 0.02 + 0.42 * once(hop) * (1 - t * 0.35);
          rabbit.rotation.z = 0.13 * Math.cos(hop * Math.PI);
          follow(rabbit.position.x, 1, 1.1);
        }, evenly, () => {
          rabbit.position.y = 0.02;
          rabbit.rotation.z = 0;
          rabbit.nudge(1.2);
          sound('tick');
          after(0.35, () => sound('tick'));
          after(0.7, () => sound('tick'));
          if (girl.lit) nod(-0.07, 0.4);
        });
        return 2.4;
      },
    ],
  };
};
