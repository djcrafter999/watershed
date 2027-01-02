const asked = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : undefined;

/** Words for the player's own screen: what to tap on a touch screen, else the keys and the mouse. The style of `paper.ts` shows the touch buttons by the same rule. */
export const byHand = (keys: string, touch: string): string => (asked?.matches === true ? touch : keys);
