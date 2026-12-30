import photos from '@/public/photos.json'

export const metadata = { title: 'Photo credits | Samalytics MLB' }

export default function PhotoCredits() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl">Photo credits</h1>
      <p className="text-sm text-538-muted mt-1 mb-4">
        Player photos come from Wikimedia Commons under the licences listed, and are cropped to fit.
      </p>
      <ul className="text-sm">
        {Object.entries(photos)
          .sort(([, a], [, b]) => a.name.localeCompare(b.name))
          .map(([id, p]) => (
            <li key={id} className="py-1.5 border-b border-538-border">
              <span className="font-bold">{p.name}</span>: {p.artist}, {p.license},{' '}
              <a href={p.page} className="underline" target="_blank" rel="noopener noreferrer">source</a>
            </li>
          ))}
      </ul>
    </div>
  )
}
