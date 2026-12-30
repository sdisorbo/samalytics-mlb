// Player photos: a freely licensed Wikimedia Commons photo (scripts/photos.py) when
// there is one, otherwise MLB's image.
import { useEffect, useState } from 'react'

export type Photo = { name: string; url: string; artist: string; license: string; page: string }
type Photos = Record<string, Photo>
type Id = string | number

let photos: Photos = {}
let request: Promise<Photos> | null = null
const onWikimedia = new Set<string>() // ids whose card picture came from Wikimedia

function loadPhotos(): Promise<Photos> {
  request ??= fetch('/photos.json')
    .then(r => (r.ok ? r.json() : {}))
    .then((p: Photos) => (photos = p))
    .catch(() => { request = null; return {} })
  return request
}

export const mlbHeadshot = (id: Id) =>
  `https://img.mlbstatic.com/mlb-photos/image/upload/d_people:generic:headshot:67:current.png/w_213,q_auto:best/v1/people/${id}/headshot/67/current`

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src
  })
}

// Faces sit near the top of most Commons photos, so keep the top square.
function topSquare(img: HTMLImageElement) {
  const side = Math.min(img.naturalWidth, img.naturalHeight)
  const c = document.createElement('canvas')
  c.width = c.height = side
  c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, 0, side, side, 0, 0, side, side)
  return loadImage(c.toDataURL())
}

export async function loadHeadshot(id: Id): Promise<HTMLImageElement | null> {
  const photo = (await loadPhotos())[String(id)]
  const img = photo && (await loadImage(photo.url))
  if (img) {
    onWikimedia.add(String(id))
    return topSquare(img)
  }
  onWikimedia.delete(String(id))
  return loadImage(mlbHeadshot(id))
}

/** Adds a credit strip under a card that used a Wikimedia photo. */
export function withPhotoCredit(card: HTMLCanvasElement, id: Id, bg = '#0D1117', fg = '#9CA3AF'): HTMLCanvasElement {
  const photo = onWikimedia.has(String(id)) ? photos[String(id)] : undefined
  if (!photo) return card
  const size = Math.max(10, Math.round(card.width * 0.016))
  const out = document.createElement('canvas')
  out.width = card.width; out.height = card.height + size * 2
  const ctx = out.getContext('2d')!
  ctx.fillStyle = bg; ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(card, 0, 0)
  ctx.fillStyle = fg; ctx.font = `${size}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(`Photo: ${photo.artist}, ${photo.license}, cropped, via Wikimedia Commons`, out.width / 2, card.height + size, out.width - size * 2)
  return out
}

export function usePhotos(): Photos {
  const [loaded, setLoaded] = useState<Photos>(photos)
  useEffect(() => { loadPhotos().then(setLoaded) }, [])
  return loaded
}
