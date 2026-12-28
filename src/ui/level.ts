/**
 * How loud it is right now, from the microphone straight to the strokes. It
 * goes past React, so the page is not drawn anew fifty times a second.
 */
type Draw = (loud: number) => void;
const draws = new Set<Draw>();

export const level = {
  hear(loud: number): void {
    for (const draw of draws) draw(loud);
  },
  show(next: Draw): () => void {
    draws.add(next);
    return () => void draws.delete(next);
  },
};
