import * as T from 'three';

/** Ground mist at daybreak (Extreme): air that thickens toward the lawn, `depth` m deep (its density falls by e over
 * that height), through which 1/`reach` of the light is lost per metre along the ground at its fullest. It lies while
 * the sun is between `sun[0]` and `sun[1]` degrees, fullest just after sunrise, and a third as much at the same sun in
 * the evening; `summer` is what a midsummer morning keeps of it. Looked up from each pixel's depth, so it costs one
 * pass and shows in the path-traced still as well (post-gpu.ts). It lies unevenly: within 150 m its density runs between
 * `patch[0]` and `patch[1]` of the mean, in pools about `patchSize` m across. */
export const MIST={depth:1.3,reach:38,sun:[-7,13] as const,peak:2,evening:.3,summer:.45,patch:[.55,1.45] as const,patchSize:14};

/** How much mist lies (0–1) at the sun's elevation (degrees), `minutes` into day `day` of the year. */
export function mistAmount(elevation:number,minutes:number,day:number){
 const [lo,hi]=MIST.sun,rise=T.MathUtils.smoothstep(elevation,lo,MIST.peak)*(1-T.MathUtils.smoothstep(elevation,MIST.peak,hi));
 const season=T.MathUtils.lerp(1,MIST.summer,Math.max(0,Math.cos((day-172)/365*2*Math.PI)));
 return rise*(minutes<720?1:MIST.evening)*season;
}
/** Lamp glow in thick air (Extreme): the lit windows and the path lights hang a halo in mist, rain and falling snow,
 * and a faint one (`clear` of it) on any night. A ray passing a lamp at distance h gathers its light in proportion to
 * the angle the lamp sees the ray under, over h: exact for a point lamp in even air, with nothing in the way; the air between takes
 * the light within about `reach` m, so a halo stays round its lamp. `nearest`
 * (m) keeps a ray through the lamp itself finite; at most `most` lamps are counted. */
export const AIR_GLOW={clear:.25,strength:.001,reach:2.5,colour:'#ffd9a8',nearest:.35,most:32};
