/** A screen that shows brighter than white is given it (Extreme). The view is exposed like a photograph, its brightest
 * surfaces near 1, and the finish presses them under white. Here the finished image keeps its look up to light of
 * `knee`; the brightest twentieth or so of a sunlit view (paving and walls in the sun, the sky by the sun, glints on
 * the pool, lamps at night) is shown brighter by its excess over `knee` to the power `curve`, up to `peak` times
 * white (post-gpu.ts). */
export const HDR={knee:.5,curve:1,peak:3};

/** Whether the screen shows above white now. `?hdr=off` and `?hdr=on` decide for it. */
export function hdrWanted(){
 const asked=new URLSearchParams(location.search).get('hdr');
 return asked!=='off'&&(asked==='on'||window.matchMedia('(dynamic-range: high)').matches);
}
