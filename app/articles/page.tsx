import ArticleCard from '@/components/articles/ArticleCard'
import { getArticles } from '@/lib/articles'

export const metadata = { title: 'Articles | Samalytics' }

export default function ArticlesPage() {
  return (
    <div>
      <div className="rule-head"><h2>All articles</h2></div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
        {getArticles().map(a => <ArticleCard key={a.slug} article={a} />)}
      </div>
    </div>
  )
}
