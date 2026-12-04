/** How long a turn card's action row takes to open; the choices start once it has. */
export const TURN_CHROME_ENTER_MS = 220;

let enterMs = TURN_CHROME_ENTER_MS;

/** The open time in use. */
export const turnChromeEnterMs = () => enterMs;

/** Test seam: `renderGameViewer` alone sets it. */
export function setTurnChromeEnterMsForTests(ms: number) {
  enterMs = ms;
}
