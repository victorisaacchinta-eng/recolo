/**
 * How loud it is right now, from the microphone straight to the strokes. It
 * goes past React, so the page is not drawn anew fifty times a second.
 */
type Draw = (loud: number) => void;
let draw: Draw | undefined;

export const level = {
  hear(loud: number): void {
    draw?.(loud);
  },
  show(next: Draw): () => void {
    draw = next;
    return () => {
      if (draw === next) draw = undefined;
    };
  },
};
