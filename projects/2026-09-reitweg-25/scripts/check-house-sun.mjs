import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/sun-position.ts'],outfile:'tmp/sun-check.mjs',bundle:true,platform:'node',format:'esm'});
const {solarPosition,moonPosition,studyInstant,sunDirection,initialSunStudy,clockLabel,SUN_SITE}=await import('../tmp/sun-check.mjs');
// The moon, against the two central eclipses of 2026: at the solar eclipse of 12 August (greatest 17:47 UTC) it stands
// within a degree of the sun from the address, new; at the lunar eclipse of 3 March (greatest 11:34 UTC) it stands
// opposite the sun, full, on the ecliptic.
{const solar=new Date('2026-08-12T17:47:00Z'),m=moonPosition(solar),s=solarPosition(solar);
 assert(Math.hypot((m.azimuth-s.azimuth)*Math.cos(s.elevation*Math.PI/180),m.elevation-s.elevation)<1,`the moon covers the sun on 12 August (${m.azimuth.toFixed(1)}°, ${m.elevation.toFixed(1)}° against ${s.azimuth.toFixed(1)}°, ${s.elevation.toFixed(1)}°)`);
 assert(m.lit<.001,'new at a solar eclipse');
 const lunar=moonPosition(new Date('2026-03-03T11:34:00Z'));
 assert(lunar.elongation>179&&Math.abs(lunar.latitude)<1&&lunar.lit>.999,`full and on the ecliptic at the lunar eclipse (elongation ${lunar.elongation.toFixed(1)}°)`);
 const lighting=fs.readFileSync('lib/house-model/lighting.ts','utf8');
 assert(/nightSky\+twilightSky\+\(env\?'':'\\ntexColor\*=uDeep;\\n'\+celestial\)/.test(lighting),'stars and the moon are drawn in the visible sky, not in the sky light');
 assert(/if\(r\.moon\.elevation>-1\)\{const \[x,y,z\]=sunDirection\(r\.moon\.azimuth,r\.moon\.elevation\);/.test(lighting),'the moon stands where it is for the date and hour');}
assert.equal(clockLabel(initialSunStudy.minutes),'17:30','the model opens at 17:30');
// Fixtures independently evaluated with NOAA's published calculator main.js,
// using the address coordinates, UTC times and its apparent altitude correction.
for(const [iso,az,el] of [
 ['2026-06-21T11:00:00Z',170.8120817745317,65.36083643197202],
 ['2026-12-21T11:00:00Z',176.8800378082446,18.69062493578818],
 ['2026-03-20T07:00:00Z',108.6889894614029,16.061231106388846],
 ['2026-09-23T15:00:00Z',245.15750543492672,20.553030047172953],
 ['2026-12-21T23:00:00Z',352.7358591259851,-65.4347805468229]
]){const actual=solarPosition(new Date(iso));assert(Math.abs(actual.azimuth-az)<.001);assert(Math.abs(actual.apparentElevation-el)<.001);}
assert.equal(studyInstant(172,780).date.toISOString(),'2026-06-21T11:00:00.000Z');
assert.equal(studyInstant(355,780).date.toISOString(),'2026-12-21T12:00:00.000Z');
assert.equal(studyInstant(88,150).date.toISOString(),'2026-03-29T01:30:00.000Z');assert.equal(studyInstant(88,150).minutes,210);
assert.equal(studyInstant(298,150).date.toISOString(),'2026-10-25T00:30:00.000Z');assert(studyInstant(298,150).notice);
// Plan north: the house's own LoD2 building fits the model turned `fit.rotation` from UTM grid north
// (scripts/build-neighbors.mjs); grid north lies the meridian convergence east of true north here,
// atan(tan(longitude − 9°) · sin(latitude)) in zone 32.
{const fit=JSON.parse(fs.readFileSync('lib/house-model/neighbors.json','utf8')).fit,rad=Math.PI/180;
 const convergence=Math.atan(Math.tan((SUN_SITE.longitude-9)*rad)*Math.sin(SUN_SITE.latitude*rad))/rad;
 assert(Math.abs(SUN_SITE.planNorthBearing-(fit.rotation+convergence))<.05,`plan north ${SUN_SITE.planNorthBearing}° against ${fit.rotation}° + ${convergence.toFixed(2)}° from the survey`);}
assert(Math.abs(sunDirection(90+SUN_SITE.planNorthBearing,0)[0]-1)<1e-10,'east roof bearing maps to +X');assert(sunDirection(0,0)[0]<0&&sunDirection(0,0)[2]<0,'true north matches plan compass');
console.log('Passed: five NOAA fixtures across seasons/day/night, CET/CEST including both transitions, and model north/east registration from the survey.');

await build({entryPoints:['lib/house-model/lighting.ts'],outfile:'tmp/lighting-check.mjs',bundle:true,platform:'node',format:'esm',packages:'external'});
const {createLighting,skyRadiance,twilight,HAZE_CAP,SUN_DISC}=await import('../tmp/lighting-check.mjs');
const scene=new T.Scene(),root=new T.Group(),renderer={shadowMap:{needsUpdate:false}};
const lighting=createLighting(renderer,scene,root,{shadowSize:1024});
const noon=lighting.apply({enabled:true,day:172,minutes:780}),sun=lighting.sun;
const direction=sun.position.clone().sub(sun.target.position).normalize(),reading=solarPosition(studyInstant(172,780).date);
assert(direction.distanceTo(new T.Vector3(...sunDirection(reading.azimuth,reading.apparentElevation)))<1e-10,'sun light follows the calculated sun');
assert(sun.intensity>0&&sun.visible);
const lamps=root.getObjectByName('evening-interior-light');let lamp;lamps.traverse(o=>{if(o.isSpotLight&&!lamp)lamp=o;});
assert(lamps.visible&&lamp.intensity===0,'the lamps stay in the scene by day, dark');
const noonFog=scene.fog.color.clone();assert(noonFog.r>0&&noonFog.b>noonFog.r,'midday haze is a pale blue');
// A mid-grey wall's exposed brightness: the key light times exposure.
const grey=r=>r.key*r.exposure;
const sunset=lighting.apply({enabled:true,day:172,minutes:1277});
assert(grey(sunset)>.2*grey(noon),'sunset stays legible, not black');
assert(scene.fog.color.r/scene.fog.color.b>noonFog.r/noonFog.b,'sunset haze is warmer than midday');
assert(sunset.dusk>.3&&lamp.intensity>0,'interior lamps come on at dusk');
// Golden hour, looking toward the sun: the haze is no brighter than HAZE_CAP white walls in that light.
// Twilight: with the sun 5° down the sky is blue overhead and orange over the place where it set; by day and at night it adds nothing.
{const set=new T.Vector3(-1,Math.sin(-5*Math.PI/180),0).normalize();
 const up=skyRadiance(new T.Vector3(0,1,0),set),there=skyRadiance(new T.Vector3(-1,.03,0).normalize(),set),opposite=skyRadiance(new T.Vector3(1,.03,0).normalize(),set);
 assert(up.b>2.5*up.r,'blue overhead at dusk');assert(there.r>1.5*there.b&&there.r>3*opposite.r,'orange where the sun set, not on the other side');
 for(const degrees of [6,-20]){const t=twilight(Math.sin(degrees*Math.PI/180));assert(t.body<1e-6&&t.glow<1e-6,`no twilight with the sun at ${degrees}°`);}}
{const golden=lighting.apply({enabled:true,day:172,minutes:1232}),toSun=new T.PerspectiveCamera(),d=sun.position.clone().sub(sun.target.position);
 toSun.lookAt(d.x,0,d.z);toSun.updateMatrixWorld();try{lighting.update(toSun,0);}catch{}
 const c=scene.fog.color,haze=.2126*c.r+.7152*c.g+.0722*c.b;
 assert(haze<=HAZE_CAP*golden.key/Math.PI*1.001,`golden hour haze toward the sun is ${(haze*Math.PI/golden.key).toFixed(1)} white walls bright`);assert(c.r>c.b,'and stays warm');}
// The drawn sky's sun fits a half-float image with its bloom on top: past 65,504 it showed as a black square at sunset.
{const visible=scene.getObjectByName('calculated-sun-sky').material,shader={uniforms:{},vertexShader:visible.vertexShader,fragmentShader:visible.fragmentShader};visible.onBeforeCompile(shader,null);
 const end=shader.fragmentShader.slice(shader.fragmentShader.indexOf('gl_FragColor')-120);
 assert(end.includes(`texColor*=min(1.0,${SUN_DISC.toFixed(1)}/max(max(texColor.r,texColor.g),max(texColor.b,1.0)));`)&&SUN_DISC*1.5<65504,'the sun is held within the image');}
const night=lighting.apply({enabled:true,day:355,minutes:0});
// Moonlight: the same light stands where the moon does, cool and far below sunlight; none with the moon down.
{const found={};
 for(let day=1;day<=365&&!(found.up&&found.down);day+=3){const r=lighting.apply({enabled:true,day,minutes:0}),d=sun.position.clone().sub(sun.target.position).normalize();
  if(r.moon.elevation>25&&r.moon.lit>.8&&!found.up){found.up=true;
   assert(sun.intensity>0&&sun.intensity<noon.key*.01,'moonlight is a faint light, under a hundredth of the noon key');assert(sun.color.b>sun.color.r,'and a cool one');
   assert(d.distanceTo(new T.Vector3(...sunDirection(r.moon.azimuth,r.moon.elevation)).normalize())<1e-9,'from where the moon stands');}
  if(r.moon.elevation<-5&&!found.down){found.down=true;assert.equal(sun.intensity,0,'no light from a moon below the horizon');}}
 assert(found.up&&found.down,'a moonlit and a moonless midnight in the year');}
lighting.apply({enabled:true,day:355,minutes:0});assert(sun.visible&&lamps.visible,'the same lights at night as by day: no shader changes with the hour');
assert(grey(night)<grey(sunset),'night is darker than sunset');
assert(Number.isFinite(night.exposure)&&night.exposure>noon.exposure);
const zenith=skyRadiance(new T.Vector3(0,1,0),new T.Vector3(...sunDirection(171,65)).normalize());
assert(zenith.b>zenith.g&&zenith.g>zenith.r,'clear zenith is blue');
lighting.dispose();
console.log('Passed: sun light follows calculated angles, sunset stays legible with warm haze and lamps, night has no direct sun, blue zenith.');

// Independent NOAA calculator event fixtures: local minutes, including both
// German clock-change days. NOAA solar noon and maximum altitude differ only
// by seconds at this latitude, so compare within one minute.
const {sunDayEvents}=await import('../tmp/sun-check.mjs');
for(const [day,rise,peak,set] of [[1,484.109,738.151,992.835],[79,378.060,742.421,1107.369],[88,419.690,799.721,1180.366],[172,315.850,796.541,1277.447],[265,421.335,787.761,1152.957],[298,408.547,718.927,1028.488],[355,481.190,732.645,984.590]]){
 const e=sunDayEvents(day);
 assert(Math.abs(e.sunrise.minutes-rise)<1,`sunrise day ${day}`);
 assert(Math.abs(e.peak.minutes-peak)<1,`peak day ${day}`);
 assert(Math.abs(e.sunset.minutes-set)<1,`sunset day ${day}`);
 assert(Math.abs(e.daylightMinutes-(set-rise))<1,`daylight day ${day}`);
}
for(let day=1;day<=365;day++){
 const e=sunDayEvents(day);assert(e.sunrise.minutes<e.peak.minutes&&e.peak.minutes<e.sunset.minutes);
 // The low sun of the morning and golden marks: 12° up, or two thirds of the way in deep winter, on either side of noon.
 assert(e.sunrise.minutes<e.morning.minutes&&e.morning.minutes<e.peak.minutes&&e.peak.minutes<e.golden.minutes&&e.golden.minutes<e.sunset.minutes);
 for(const mark of [e.morning,e.golden])assert(Math.abs(solarPosition(mark.date).elevation-Math.min(12,e.peak.elevation*2/3))<.01,`low sun on day ${day}`);
 assert(e.dusk.minutes>e.sunset.minutes&&Math.abs(solarPosition(e.dusk.date).elevation+5)<.01,`dusk on day ${day}: the sun 5° down`);
 assert(Math.abs(solarPosition(e.sunrise.date).elevation+.833)<.005);
 assert(Math.abs(solarPosition(e.sunset.date).elevation+.833)<.005);
 assert(e.daylightMinutes>500&&e.daylightMinutes<970);
}
console.log('Passed: sunrise/peak/sunset NOAA fixtures, clock-change day lengths, and all 365 daily event orderings/horizon crossings.');
