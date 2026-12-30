const asked = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;

/** Whether the player asked their system for less motion. It follows the setting while the page is open. */
export const wantsStill = (): boolean => asked?.matches === true;
