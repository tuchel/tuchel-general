// The same condition as the phone rules in style.css. A phone on its side is wide but not tall.
const small = matchMedia('(max-width: 759px), (max-height: 520px)')
export const phone = () => small.matches
/** Held sideways, a phone shows its sheets at the right instead of at the bottom. */
export const sideways = () => small.matches && innerWidth > innerHeight
/** How much of the screen a half-open sheet takes; style.css uses the same numbers. */
export const PEEK = { profile: () => Math.max(250, innerHeight * 0.38), half: () => innerHeight * 0.5, side: () => Math.min(380, innerWidth * 0.5) }
