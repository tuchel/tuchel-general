/** The Pilates Design Studio works in the guest wing's own frame: world plan coordinates turned by the wing's angle so
 * its walls run along the axes (x east, z south). Shared by the plan cut script and the viewer. */
export const STUDIO_TURN=-0.093;
const c=Math.cos(STUDIO_TURN),s=Math.sin(STUDIO_TURN);
export const toStudio=(x:number,z:number):[number,number]=>[x*c-z*s,x*s+z*c];
export const fromStudio=(x:number,z:number):[number,number]=>[x*c+z*s,-x*s+z*c];
/** Plan extent shown in the studio: the Entrée, yoga room and wellness room, wall to wall. */
export const STUDIO_BOUNDS=[-25.1,8.75,-17.35,21.3] as const;
