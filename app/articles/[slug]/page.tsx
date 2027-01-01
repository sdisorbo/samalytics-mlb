import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ArticleChart from '@/components/articles/Chart'
import { getArticles, getCover, niceDate } from '@/lib/articles'

export const dynamicParams = false
export const generateStaticParams = () => getArticles().map(a => ({ slug: a.slug }))

const find = (slug: string) => getArticles().find(a => a.slug === slug)

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const a = find(params.slug)
  return a ? { title: `${a.title} | Samalytics`, description: a.dek } : {}
}

export default function ArticlePage({ params }: { params: { slug: string } }) {
  const a = find(params.slug)
  if (!a) notFound()
  const cover = getCover(a)
  return (
    <article className="max-w-2xl mx-auto py-4">
      <Link href="/articles" className="text-xs text-538-muted hover:text-538-text">← All articles</Link>
      <p className="caps mt-6">{a.category} · {niceDate(a.date)}</p>
      <h1 className="text-3xl mt-2">{a.title}</h1>
      <p className="text-lg text-538-muted mt-2">{a.dek}</p>
      {cover && (
        <figure className="mt-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover.url} alt={a.cover.alt} className="w-full object-cover" style={{ aspectRatio: '16 / 10', objectPosition: a.cover.position ?? cover.position ?? '50% 20%' }} />
          <figcaption className="text-[10px] text-538-muted text-right mt-1">
            Photo: {cover.artist}, {cover.license}, cropped. <a className="underline" href={cover.page} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>
          </figcaption>
        </figure>
      )}
      <div className="mt-6">
        {a.blocks.map((b, i) =>
          b.type === 'p' ? <p key={i} className="text-[17px] leading-relaxed mb-4">{b.text}</p>
          : b.type === 'h' ? <h2 key={i} className="text-xl font-bold mt-8 mb-3">{b.text}</h2>
          : <ArticleChart key={i} chart={b.chart} />)}
      </div>
      <div className="mt-10 border-t border-538-border pt-3 text-xs text-538-muted">
        <p className="caps mb-1">Sources</p>
        <ul className="space-y-1">
          {a.sources.map(s => <li key={s.url}><a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}
        </ul>
        <p className="mt-3">Researched and written by an AI model from the sources above and Samalytics data.</p>
      </div>
    </article>
  )
}
