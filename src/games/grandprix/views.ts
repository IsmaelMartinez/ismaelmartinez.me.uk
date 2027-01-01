/** What the screens and the camera both know of the pictures, and no more than that: `gl/camera.ts` comes with three.js, which is not there yet when the title is. */
export type View = 'chase' | 'low' | 'pod' | 'cockpit';
export const VIEWS: readonly View[] = ['chase', 'low', 'pod', 'cockpit'];
/** Where in the opening each of its pictures ends: down the grid through a long lens, close by the front row, the one to beat, and round the player into the driving view. */
export const OPENING = [0.24, 0.42, 0.6] as const;
