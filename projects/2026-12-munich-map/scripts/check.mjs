// Checks every company file. With --write it also writes the files the site loads:
// web/public/data/index.json for the map and one file per full profile.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'data/companies')
const city = JSON.parse(fs.readFileSync(path.join(root, 'web/public/city/region.json'), 'utf8'))
const areas = JSON.parse(fs.readFileSync(path.join(root, 'data/areas.json'), 'utf8'))
const SECTORS = ['robotics', 'space', 'mobility', 'fusion', 'quantum', 'climate', 'life', 'food', 'software', 'finance', 'consumer', 'defense']
const TEAMS = ['1-10', '11-50', '51-250', '251-1000', '1000+']
const REVENUES = ['under 1', '1-10', '10-50', '50+'] // millions of euros
const REACH = 65_000 // meters from Marienplatz that still count as greater Munich
const PLOT = 104 // half the width of a scene's plot in meters, as in web/src/scenes.ts
const KITS = [...fs.readFileSync(path.join(root, 'web/src/kits.ts'), 'utf8').matchAll(/^  (\w+): \['/gm)].map((m) => m[1])
const STALE_DAYS = 180
const errors = []
const warnings = []
const all = []

const meters = ([lon, lat]) => [
  (lon - city.origin[0]) * 111320 * Math.cos((city.origin[1] * Math.PI) / 180),
  (lat - city.origin[1]) * 111200,
]
const plot = (c) => meters(c.at).map((v, i) => v + (c.offset?.[i] ?? 0))

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const c = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
  const need = (ok, what) => ok || errors.push(`${file}: ${what}`)
  need(c.id === file.replace('.json', ''), 'id must match the file name')
  for (const k of ['name', 'hover']) need(c[k]?.trim(), `missing ${k}`)
  need(c.hover?.length <= 110, 'the hover sentence is longer than 110 characters')
  need(SECTORS.includes(c.sector), `unknown sector ${c.sector}`)
  need(['scene', 'light'].includes(c.depth), `unknown depth ${c.depth}`)
  need(!c.at || c.address || c.district, 'a place on the map needs an address or a district')
  need(!(c.address && !c.at), 'an address needs coordinates')
  need(c.sector !== 'defense' || !c.address, 'defense companies are placed by district only')
  need(!c.at || Math.hypot(...meters(c.at)) < REACH, 'is outside greater Munich')
  need(KITS.includes(c.kit), `unknown kit ${c.kit}`)
  need(c.ratings?.length === 4 && c.ratings.every((r) => r >= 0 && r <= 5), 'needs four ratings from 0 to 5')
  need(c.score === c.ratings?.[0] * 10 + c.ratings?.[1] * 4 + c.ratings?.[2] * 4 + c.ratings?.[3] * 2, 'the score does not match the ratings')
  need(c.founded === undefined || (c.founded > 1950 && c.founded <= new Date().getFullYear()), 'odd founding year')
  need(c.team === undefined || TEAMS.includes(c.team), `unknown team size ${c.team}`)
  need(c.revenue === undefined || REVENUES.includes(c.revenue), `unknown revenue band ${c.revenue}`)
  need(c.sources?.length >= (c.depth === 'scene' ? 2 : 1), 'needs more sources')
  for (const s of c.sources ?? []) need(/^https:\/\//.test(s.url) && s.title, 'a source lacks an https address or a title')
  need(/^\d{4}-\d{2}-\d{2}$/.test(c.checked), 'missing the date it was checked')
  if (c.depth === 'scene') {
    for (const k of ['sign', 'telling', 'today', 'next']) need(c[k]?.trim(), `missing ${k}`)
    need(c.sign?.split(/\s+/).length <= 5, 'sign is longer than five words')
    for (const k of ['dinner', 'engineer', 'investor']) need(c.levels?.[k]?.trim(), `missing the ${k} text`)
    need(c.facts?.length >= 3, 'needs at least three facts')
    for (const x of [...(c.facts ?? []), ...(c.timeline ?? [])]) need(c.sources?.[x.source], `no source for "${x.label ?? x.text}"`)
    for (const t of c.timeline ?? []) need(/^\d{4}(-\d{2})?$/.test(t.date), `bad date ${t.date}`)
    need(Math.hypot(...(c.offset ?? [0, 0])) < 300, 'the scene stands more than 300 m from the door')
  }
  const age = (Date.now() - Date.parse(c.checked)) / 864e5
  if (age > STALE_DAYS) warnings.push(`${file}: last checked ${Math.round(age)} days ago`)
  all.push(c)
}

const scenes = all.filter((c) => c.depth === 'scene')
for (const [i, a] of scenes.entries())
  for (const b of scenes.slice(i + 1)) {
    const [p, q] = [plot(a), plot(b)]
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < PLOT * 2 * Math.SQRT2) errors.push(`${a.id} and ${b.id}: their scenes may overlap`)
  }

for (const w of warnings) console.warn('warning:', w)
for (const e of errors) console.error('error:', e)
console.log(`${all.length} companies, ${errors.length} errors, ${warnings.length} warnings`)
if (errors.length) process.exit(1)

if (process.argv.includes('--write')) {
  const out = path.join(root, 'web/public/data')
  // Keep the folder in place, because a running dev server stops serving it once it is deleted.
  const profiles = path.join(out, 'profiles')
  fs.mkdirSync(profiles, { recursive: true })
  for (const f of fs.readdirSync(profiles)) if (!all.some((c) => `${c.id}.json` === f)) fs.rmSync(path.join(profiles, f))
  const centers = areas.map(([name, lon, lat]) => ({ name, at: meters([lon, lat]).map(Math.round) }))
  const index = all.map(({ levels, facts, timeline, links, today, next, telling, at, offset, collected, ...c }) => {
    if (levels) fs.writeFileSync(path.join(out, 'profiles', `${c.id}.json`), JSON.stringify({ levels, facts, timeline, links, today, next, telling }))
    if (!at) return { ...c, area: 'Address not confirmed' }
    const xy = meters(at).map(Math.round)
    const area = centers.reduce((a, b) => (dist(b.at, xy) < dist(a.at, xy) ? b : a)).name
    return { ...c, xy, area, ...(offset && { plot: plot({ at, offset }).map(Math.round) }), ...(telling && { telling }) }
  })
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ areas: centers, companies: index }))
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
