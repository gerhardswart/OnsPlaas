import type { Stage } from './chopping';

/** The mini game of one cooking step, played up close in KitchenScene. Positions come in canvas pixels. */
export interface StepGame {
  /** How far along it is, 0 to 1, for the family watching. */
  readonly share: number;
  /** Put everything in its place, also after the screen changed size. What is done stays done. */
  layout(st: Stage): void;
  update(dt: number): void;
  destroy(): void;
  down(id: number, px: number, py: number): void;
  move(id: number, px: number, py: number): void;
  up(id: number): void;
  /** The space bar. */
  key(): void;
  /** An arrow key is held (1 is right or up, -1 is left or down) or let go (0). */
  hold?(dir: number): void;
}

/** A step is finished: did it earn its star, and what to call out. */
export type StepEnd = (star: boolean, msg: string) => void;
