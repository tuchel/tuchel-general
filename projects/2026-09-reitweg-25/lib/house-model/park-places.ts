/** Places to stand in Bernrieder Park (park.ts): where, and what to look at, in metres from the house. Heights come from the park's own ground. */
export type ParkPlace='gate'|'oaks'|'wood'|'meadow'|'shore';
export const parkPlaces:Record<ParkPlace,{label:string;caption:string;at:[number,number];to:[number,number];/** How high over the ground there to look (m). */up:number}>={
 gate:{label:'Way in',caption:'Where the garden’s meadow meets the park',at:[92,-30],to:[180,-20],up:3},
 oaks:{label:'Old oaks',caption:'Open meadow between the groups of trees',at:[165,-150],to:[215,-215],up:4},
 wood:{label:'Wood',caption:'Among the tall trees',at:[345,75],to:[352,20],up:4},
 meadow:{label:'Great meadow',caption:'Looking back up toward the house',at:[545,60],to:[330,130],up:4},
 shore:{label:'Lake shore',caption:'Lake Starnberg and its eastern bank',at:[713,476],to:[900,330],up:-1},
};
