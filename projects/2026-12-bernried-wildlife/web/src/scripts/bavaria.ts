// Bavaria distribution map: MapLibre drawing only bundled geometry (no tiles, no glyph server),
// styled as an engraved plate. Occurrence grids are static JSON written at build time.
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import geo from '../data/geo.json';
import places from '../../../data/places.json';

type Ring = number[][];
const fc = (features: any[]) => ({ type: 'FeatureCollection', features }) as any;
const poly = (ring: Ring, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } });
const line = (l: Ring, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: l } });

maplibregl.setWorkerUrl(workerUrl);
const g = geo as any; const P = places as any;
const WORLD: Ring = [[-10, 30], [40, 30], [40, 65], [-10, 65], [-10, 30]];
const bavariaRing: Ring = g.bavaria[0][0];
const cities = ['muenchen', 'nuernberg', 'augsburg', 'regensburg', 'wuerzburg', 'passau', 'ingolstadt'];

function style(): any {
  return {
    version: 8,
    sources: {
      mask: { type: 'geojson', data: fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD, bavariaRing] } }]) },
      bavaria: { type: 'geojson', data: fc([poly(bavariaRing)]) },
      states: { type: 'geojson', data: fc(g.otherStates.map((r: Ring) => line(r))) },
      countries: { type: 'geojson', data: fc(g.countries.map((c: any) => line(c.ring))) },
      rivers: { type: 'geojson', data: fc(g.rivers.map((r: any) => line(r.line, { major: r.major ? 1 : 0 }))) },
      lakes: { type: 'geojson', data: fc(g.lakes.map((l: any) => poly(l.ring))) },
      occ: { type: 'geojson', data: fc([]) },
      home: { type: 'geojson', data: fc([{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [P.bernried.lon, P.bernried.lat] } }]) },
    },
    layers: [
      { id: 'paper', type: 'background', paint: { 'background-color': '#e9dfc6' } },
      { id: 'bavaria-fill', type: 'fill', source: 'bavaria', paint: { 'fill-color': '#f8f2e2' } },
      { id: 'countries', type: 'line', source: 'countries', paint: { 'line-color': '#8a7c68', 'line-width': 0.8, 'line-dasharray': [5, 3] } },
      { id: 'states', type: 'line', source: 'states', paint: { 'line-color': '#a39478', 'line-width': 0.6, 'line-dasharray': [2, 3] } },
      { id: 'rivers', type: 'line', source: 'rivers', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#5d8088', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, ['case', ['==', ['get', 'major'], 1], 1.1, 0.6], 9, ['case', ['==', ['get', 'major'], 1], 2.6, 1.4]], 'line-opacity': 0.85 } },
      { id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': '#a9c3c1', 'fill-outline-color': '#48686e' } },
      { id: 'occ', type: 'circle', source: 'occ', paint: {
        'circle-color': '#8a3a1c',
        'circle-opacity': ['interpolate', ['linear'], ['get', 't'], 0, 0.5, 1, 0.92],
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 5, ['*', ['get', 'r'], 0.6], 6.3, ['get', 'r'], 9, ['*', ['get', 'r'], 6.4]],
        'circle-stroke-color': '#3a1a0c', 'circle-stroke-width': 0.4, 'circle-stroke-opacity': 0.5,
      } },
      { id: 'mask', type: 'fill', source: 'mask', paint: { 'fill-color': '#e9dfc6', 'fill-opacity': 0.55 } },
      { id: 'bavaria-shadow', type: 'line', source: 'bavaria', paint: { 'line-color': '#2b241c', 'line-width': 5, 'line-opacity': 0.08, 'line-offset': 2.5 } },
      { id: 'bavaria-line', type: 'line', source: 'bavaria', layout: { 'line-join': 'round' }, paint: { 'line-color': '#2b241c', 'line-width': 1.3 } },
      { id: 'home-ring', type: 'circle', source: 'home', paint: { 'circle-radius': 9, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#2b241c', 'circle-stroke-width': 1.2 } },
      { id: 'home-dot', type: 'circle', source: 'home', paint: { 'circle-radius': 2.6, 'circle-color': '#2b241c' } },
    ],
  };
}

const cache = new Map<string, any>();
async function loadOcc(base: string, id: string) {
  if (cache.has(id)) return cache.get(id);
  const res = await fetch(`${base}data/occ/${id}.json`);
  const data = await res.json(); cache.set(id, data); return data;
}
function occFeatures(data: { max: number; cells: [number, number, number][] }) {
  const lmax = Math.log(data.max + 1);
  return fc(data.cells.map(([lon, lat, n]) => {
    const t = Math.log(n + 1) / lmax; // 0..1 on a log scale
    return { type: 'Feature', properties: { n, t, r: 0.9 + t * 3.4 }, geometry: { type: 'Point', coordinates: [lon, lat] } };
  }));
}

const label = (text: string, cls: string) => { const el = document.createElement('div'); el.className = `bav-label ${cls}`; el.textContent = text; return el; };

let live: maplibregl.Map[] = [];
document.addEventListener('astro:before-swap', () => { live.forEach((m) => m.remove()); live = []; });

export function initBavaria(reduced: boolean) {
  const base = document.body.dataset.base ?? '/';
  document.querySelectorAll<HTMLElement>('[data-bavaria-map]').forEach((el) => {
    if (el.dataset.ready) return; el.dataset.ready = '1';
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: el, style: style(), attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false,
        bounds: [[8.75, 47.1], [14.05, 50.7]], fitBoundsOptions: { padding: 14 }, maxBounds: [[5.5, 45.3], [17.5, 52.3]], minZoom: 4.5, maxZoom: 9.5,
        cooperativeGestures: true, fadeDuration: 0,
      });
    } catch (err) {
      el.classList.add('no-webgl'); el.textContent = 'This map needs WebGL, which is not available in this browser.'; return;
    }
    live.push(map);
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    for (const c of cities) new maplibregl.Marker({ element: label(P[c].label, 'city'), anchor: 'left', offset: [5, 0] }).setLngLat([P[c].lon, P[c].lat]).addTo(map);
    for (const c of cities) { const d = document.createElement('div'); d.className = 'bav-citydot'; new maplibregl.Marker({ element: d }).setLngLat([P[c].lon, P[c].lat]).addTo(map); }
    new maplibregl.Marker({ element: label('Bernried', 'home'), anchor: 'right', offset: [-12, 0] }).setLngLat([P.bernried.lon, P.bernried.lat]).addTo(map);
    new maplibregl.Marker({ element: label('The Alps', 'region'), anchor: 'center' }).setLngLat([11.9, 47.38]).addTo(map);
    new maplibregl.Marker({ element: label('Danube', 'river'), anchor: 'center' }).setLngLat([12.72, 48.86]).addTo(map);

    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'bav-pop', offset: 8 });
    map.on('mousemove', 'occ', (e) => { const f = e.features?.[0]; if (!f) return; const n = f.properties!.n as number; popup.setLngLat((f.geometry as any).coordinates).setText(`${n.toLocaleString('en-US')} record${n === 1 ? '' : 's'} in this square`).addTo(map); map.getCanvas().style.cursor = 'crosshair'; });
    map.on('mouseleave', 'occ', () => { popup.remove(); map.getCanvas().style.cursor = ''; });

    const show = async (id: string) => {
      const data = await loadOcc(base, id);
      const src = map.getSource('occ') as maplibregl.GeoJSONSource;
      src.setData(occFeatures(data));
      el.dataset.shown = id; el.dataset.cells = String(data.cells.length);
      if (!reduced) { // ink blooms in
        const t0 = performance.now();
        const step = (now: number) => { const k = Math.min(1, (now - t0) / 900); if (!map.getLayer('occ')) return; map.setPaintProperty('occ', 'circle-opacity', ['*', k, ['interpolate', ['linear'], ['get', 't'], 0, 0.5, 1, 0.92]]); if (k < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      }
    };
    (el as any).showSpecies = show;
    map.on('load', () => { el.dataset.loaded = '1'; if (el.dataset.species) show(el.dataset.species); el.dispatchEvent(new CustomEvent('bavaria-ready')); });
  });

  // Species picker on the Bavaria page
  const picker = document.querySelector<HTMLSelectElement>('[data-bavaria-picker]');
  const mapEl = document.querySelector<HTMLElement>('[data-bavaria-map]:not([data-static])');
  if (picker && mapEl && !picker.dataset.ready) {
    picker.dataset.ready = '1';
    const panels = document.querySelectorAll<HTMLElement>('[data-bavaria-panel]');
    const apply = (id: string, push = true) => {
      picker.value = id; mapEl.dataset.species = id;
      panels.forEach((p) => (p.hidden = p.dataset.bavariaPanel !== id));
      if (mapEl.dataset.loaded) (mapEl as any).showSpecies?.(id);
      if (push) history.replaceState(history.state, '', `?species=${id}`);
    };
    const want = new URLSearchParams(location.search).get('species');
    apply(want && picker.querySelector(`option[value="${want}"]`) ? want : picker.value, false);
    picker.addEventListener('change', () => apply(picker.value));
    document.querySelectorAll<HTMLButtonElement>('[data-bavaria-step]').forEach((b) => b.addEventListener('click', () => {
      const n = picker.options.length; const i = (picker.selectedIndex + Number(b.dataset.bavariaStep) + n) % n; apply(picker.options[i].value);
    }));
  }
}
