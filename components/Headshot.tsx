'use client'

import { usePhotos } from '@/lib/headshots'

export const initials = (name: string) => {
  const parts = name.replace(/\b(Jr\.?|Sr\.?|II|III|IV)$/, '').trim().split(/\s+/)
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase()
}

/** Round Wikimedia photo, or the player's initials (the same rule as the contracts pages). */
export default function Headshot({ id, name, size = 32 }: { id: number | string | null | undefined; name: string; size?: number }) {
  const photo = usePhotos()[String(id)]
  const style = { width: size, height: size, background: 'var(--color-hover)' }
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo.url} alt="" loading="lazy" className="rounded-full object-cover object-top shrink-0" style={style} title={`Photo: ${photo.artist}, ${photo.license}`} />
  }
  return (
    <span aria-hidden className="rounded-full shrink-0 inline-flex items-center justify-center font-mono text-538-muted" style={{ ...style, fontSize: size * 0.36 }}>
      {initials(name)}
    </span>
  )
}
