// Helpers for the morning run.
//   node scripts/articles.mjs due     says whether a new set of articles is due (every 3 days)
//   node scripts/articles.mjs check   validates every article; exits 1 on any problem
import fs from 'fs'

const DIR = 'content/articles'
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort()

if (process.argv[2] === 'due') {
  const last = files.at(-1)?.slice(0, 10)
  const days = last ? Math.floor((Date.now() - Date.parse(`${last}T00:00:00Z`)) / 86400000) : Infinity
  console.log(days >= 3 ? `DUE (last articles: ${last ?? 'none'})` : `NOT DUE (last articles: ${last}, ${days} day(s) ago)`)
  process.exit(0)
}

const BANNED = ['delve', 'testament', 'landscape', 'tapestry', 'game-changer', 'game changer', 'underscore', 'showcase', 'pivotal', 'crucial',
  'leverage', 'robust', 'seamless', 'elevate', 'unleash', 'in the world of', "it's worth noting", 'it is worth noting', "it's important to",
  'in conclusion', 'moreover', 'furthermore', 'not just', 'whether you', "let's dive", 'deep dive', 'navigate', 'realm', 'boasts', 'stands out as']
const readPhotos = f => JSON.parse(fs.readFileSync(`public/${f}`, 'utf-8'))
const photos = { ...readPhotos('photos.json'), ...readPhotos('action-photos.json') }
const problems = []
const num = v => typeof v === 'number' && Number.isFinite(v)
const str = v => typeof v === 'string' && v.trim() !== ''

for (const f of files) {
  const bad = m => problems.push(`${f}: ${m}`)
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.json$/.test(f)) bad('file name must be YYYY-MM-DD-words.json')
  let a
  try { a = JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf-8')) } catch (e) { bad(`not valid JSON: ${e.message}`); continue }
  if (a.date !== f.slice(0, 10)) bad('date must match the file name')
  if (!['Moves', 'Procurement', 'Data'].includes(a.category)) bad('category must be Moves, Procurement or Data')
  if (!str(a.title) || a.title.length > 80) bad('title is missing or over 80 characters')
  if (!str(a.dek) || a.dek.length > 180) bad('dek is missing or over 180 characters')
  if (!photos[String(a.cover?.playerId)]) bad('cover.playerId has no photo in public/photos.json')
  if (!str(a.cover?.alt)) bad('cover.alt is missing')
  if (!a.sources?.length || !a.sources.every(s => str(s.label) && /^https:\/\//.test(s.url))) bad('sources need a label and an https url')
  const blocks = a.blocks ?? []
  if (!blocks.some(b => b.type === 'chart')) bad('needs at least one chart')
  for (const b of blocks) {
    if (b.type === 'p' || b.type === 'h') { if (!str(b.text)) bad('empty text block'); continue }
    const c = b.chart
    if (b.type !== 'chart' || !str(c?.title)) { bad('unknown block, or chart without a title'); continue }
    const ok =
      c.kind === 'bars' ? c.items?.length && c.items.every(i => str(i.label) && num(i.value)) :
      c.kind === 'scatter' ? str(c.xLabel) && str(c.yLabel) && c.points?.length > 2 && c.points.every(p => num(p.x) && num(p.y)) :
      c.kind === 'line' ? c.x?.length > 1 && c.series?.length && c.series.length <= 4 && c.series.every(s => str(s.name) && s.values?.length === c.x.length && s.values.some(num) && s.values.every(v => v === null || num(v))) :
      c.kind === 'table' ? c.columns?.length && c.rows?.length && c.rows.every(r => r.length === c.columns.length) : false
    if (!ok) bad(`chart "${c.title}" has missing or invalid data for kind "${c.kind}"`)
  }
  const words = blocks.filter(b => b.type === 'p').map(b => b.text).join(' ').split(/\s+/).length
  if (words < 120 || words > 500) bad(`body is ${words} words; keep it between 120 and 500`)
  const prose = JSON.stringify([a.title, a.dek, blocks]).toLowerCase()
  for (const w of BANNED) if (prose.includes(w)) bad(`banned phrase: "${w}"`)
  if (prose.includes('—')) bad('no em dashes')
}

if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
console.log(`OK: ${files.length} article(s)`)
