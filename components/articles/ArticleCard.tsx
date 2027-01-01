import Link from 'next/link'
import { getCover, niceDate, type Article } from '@/lib/articles'

export default function ArticleCard({ article: a, lead }: { article: Article; lead?: boolean }) {
  const cover = getCover(a)
  return (
    <Link href={`/articles/${a.slug}`} className="group block">
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover.url} alt={a.cover.alt} className="w-full object-cover mb-3" style={{ aspectRatio: lead ? '16 / 10' : '16 / 9', objectPosition: a.cover.position ?? cover.position ?? '50% 20%', background: 'var(--color-hover)' }} />
      )}
      <span className="caps">{a.category} · {niceDate(a.date)}</span>
      <h2 className={`font-bold leading-tight mt-1 group-hover:underline ${lead ? 'text-3xl' : 'text-xl'}`}>{a.title}</h2>
      <p className={`text-538-muted mt-1.5 ${lead ? 'text-base' : 'text-sm'}`}>{a.dek}</p>
      {cover && <p className="text-[10px] text-538-muted mt-1">Photo: {cover.artist}, {cover.license}</p>}
    </Link>
  )
}
