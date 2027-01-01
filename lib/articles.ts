// Articles are JSON files in content/articles, added by the morning run (see docs/articles.md).
import fs from 'fs'
import path from 'path'
import actionPhotos from '@/public/action-photos.json'

export type Chart =
  | { kind: 'bars'; title: string; subtitle?: string; note?: string; prefix?: string; suffix?: string; decimals?: number; items: { label: string; value: number; detail?: string; highlight?: boolean }[] }
  | { kind: 'scatter'; title: string; subtitle?: string; note?: string; xLabel: string; yLabel: string; trend?: boolean; points: { x: number; y: number; label?: string }[] }
  | { kind: 'line'; title: string; subtitle?: string; note?: string; x: string[]; suffix?: string; series: { name: string; values: (number | null)[] }[] }
  | { kind: 'table'; title: string; subtitle?: string; note?: string; columns: string[]; rows: (string | number)[][] }

export type Block = { type: 'p'; text: string } | { type: 'h'; text: string } | { type: 'chart'; chart: Chart }

export interface Article {
  slug: string
  date: string
  category: 'Moves' | 'Procurement' | 'Data'
  title: string
  dek: string
  cover: { playerId: number; alt: string; position?: string }
  blocks: Block[]
  sources: { label: string; url: string }[]
}

export type Cover = { url: string; artist: string; license: string; page: string; position?: string } | null

const DIR = path.join(process.cwd(), 'content', 'articles')

/** Newest first. The file name (date-title) is the address. */
export function getArticles(): Article[] {
  let files: string[] = []
  try { files = fs.readdirSync(DIR).filter(f => f.endsWith('.json')) } catch { return [] }
  return files.flatMap(f => {
    try {
      return [{ ...JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf-8')), slug: f.replace(/\.json$/, '') } as Article]
    } catch { return [] }
  }).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}

export function getCover(article: Article): Cover {
  // An in-game shot in action-photos.json wins over the player's headshot.
  const action = (actionPhotos as Record<string, Cover>)[String(article.cover.playerId)]
  if (action) return action
  try {
    const photos = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', 'photos.json'), 'utf-8'))
    return photos[String(article.cover.playerId)] ?? null
  } catch { return null }
}

export const niceDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
