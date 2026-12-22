/** The finish of a photograph of a sunlit room, applied in the output pass (post.ts) and eased in as the camera goes
 * indoors (`indoor` 0 outdoors, 1 in a closed room; lighting.ts, roomExposure):
 * - white balance: indoors, as a phone camera does, the balance moves from daylight towards the warmer light that fills a
 *   room, so the blue of the sky no longer greys white walls; the gain keeps brightness;
 * - contrast: an S-curve on perceptual values that holds black, mid-grey and white, deepening shadows and lifting light
 *   tones without clipping, in the spirit of AgX's Punchy look;
 * - colour: saturation around each pixel's luminance, a little less indoors, where wood and warm plaster bring their own;
 * - corner shading: ambient occlusion blends in less, since rooms lit by bounced sunlight have soft corners;
 * - shadow lift: as a phone camera's HDR does, what the sun misses is raised before the S-curve: indoors the far side of
 *   a room, outdoors by day the shaded side of the house. A sunlit surface takes 20 to 50 times the light of a shaded
 *   one, which the eye takes in at once and a single exposure cannot; black and the sunlit tones stay where they were
 *   (shadowLift). Outdoors it fades as the lamps come on: the night stays dark. */
const WARM=[1.065,.9945,.875];
/** In the evening the lamps are the room's light, and they are already warm (#ffd9a8, linear 1, 0.69, 0.39), while what
 * is left of the sky through the windows is blue. A camera balances part of the way towards the lamps: each channel's
 * gain is the lamp's colour to the power −0.3, scaled to keep brightness, so lamplight reads as warm rather than orange
 * and the walls the sky still reaches stay near white rather than turning blue. */
const LAMPLIT=[.904,1.009,1.197];
/** `lamps` (0–1): how far the evening lamps are on (lighting.ts, dusk). */
export function finish(indoor:number,lamps=0){
 const t=Math.min(1,Math.max(0,indoor)),l=t*Math.min(1,Math.max(0,lamps));
 return {balance:WARM.map((g,i)=>1+(g-1)*t+(LAMPLIT[i]-g)*l),contrast:1.09+.09*t,saturation:1.07-.05*t,occlusion:.85-.31*t,lift:LIFT*Math.max(t,1-Math.min(1,Math.max(0,lamps)))};
}
/** How far the shadow lift raises dark tones indoors (at most about 0.07 on the perceptual scale, around 0.2). */
const LIFT=.75;
/** The shadow lift on a perceptual luminance, as the output shader applies it: m + lift·m·(1 − m)⁴. */
export const shadowLift=(m:number,lift:number)=>m+lift*m*(1-m)**4;
/** The S-curve on linear display values, as the output shader applies it: 0, 0.5 on the perceptual scale and 1 stay. */
export function sCurve(x:number,contrast:number){
 const e=Math.min(1,Math.max(0,x))**(1/2.2),p=e**contrast,q=(1-e)**contrast;
 return (p/Math.max(p+q,1e-5))**2.2;
}
