// Checks every company file before a build. A company without sources, a confirmed
// address or a readable sign does not get on the map.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'data/companies')
const city = JSON.parse(fs.readFileSync(path.join(root, 'web/public/city.json'), 'utf8'))
const SECTORS = ['robotics', 'space', 'fusion', 'quantum', 'life', 'software']
const HALF = 104 // half the width of a plot, in meters; matches web/src/scenes.ts
const STALE_DAYS = 180
const errors = []
const warnings = []
const all = []

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const c = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
  const need = (ok, what) => ok || errors.push(`${file}: ${what}`)
  need(c.id === file.replace('.json', ''), 'id must match the file name')
  for (const k of ['name', 'sign', 'hover', 'telling', 'address', 'today', 'next']) need(c[k]?.trim(), `missing ${k}`)
  need(SECTORS.includes(c.sector), `unknown sector ${c.sector}`)
  need(c.sign?.split(/\s+/).length <= 5, 'sign is longer than five words')
  for (const k of ['dinner', 'engineer', 'investor']) need(c.levels?.[k]?.trim(), `missing the ${k} text`)
  need(c.sources?.length >= 2, 'needs at least two sources')
  for (const s of c.sources ?? []) need(/^https:\/\//.test(s.url) && s.title, 'a source lacks an https address or a title')
  need(c.facts?.length >= 3, 'needs at least three facts')
  for (const x of [...(c.facts ?? []), ...(c.timeline ?? [])]) need(c.sources?.[x.source], `no source for "${x.label ?? x.text}"`)
  for (const t of c.timeline ?? []) need(/^\d{4}(-\d{2})?$/.test(t.date), `bad date ${t.date}`)
  need(/^\d{4}-\d{2}-\d{2}$/.test(c.checked), 'missing the date it was checked')
  const age = (Date.now() - Date.parse(c.checked)) / 864e5
  if (age > STALE_DAYS) warnings.push(`${file}: last checked ${Math.round(age)} days ago`)
  const door = toMeters(c.door)
  need(Math.hypot(...door) < city.radius, 'the address is outside the baked city')
  const nudge = Math.hypot(door[0] - c.plot[0], door[1] - c.plot[1])
  need(nudge < 300, `the scene stands ${Math.round(nudge)} m from the door`)
  all.push(c)
}

for (const [i, a] of all.entries())
  for (const b of all.slice(i + 1))
    if (Math.hypot(a.plot[0] - b.plot[0], a.plot[1] - b.plot[1]) < HALF * 2 * Math.SQRT2)
      errors.push(`${a.id} and ${b.id}: their scenes may overlap`)

function toMeters([lon, lat]) {
  return [(lon - city.origin[0]) * 111320 * Math.cos((city.origin[1] * Math.PI) / 180), (lat - city.origin[1]) * 111200]
}

for (const w of warnings) console.warn('warning:', w)
for (const e of errors) console.error('error:', e)
console.log(`${all.length} companies, ${errors.length} errors, ${warnings.length} warnings`)
process.exit(errors.length ? 1 : 0)
