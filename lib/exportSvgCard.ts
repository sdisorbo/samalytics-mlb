// Copies an on-screen SVG chart as a PNG card (headshot, name, team logo).
import { loadHeadshot, withPhotoCredit } from '@/lib/headshots'

const SLUGS: Record<string, string> = {
  AZ: 'ari', ARI: 'ari', WSH: 'wsh', CWS: 'cws', TB: 'tb', TBR: 'tb', KC: 'kc', KCR: 'kc', SD: 'sd', SDP: 'sd', SF: 'sf', SFG: 'sf',
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src
  })
}

export async function exportSvgCard(svg: SVGSVGElement, opts: {
  playerId: string; name: string; teamAbbr: string; subtitle: string; fileName: string
}) {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(name).trim()

  const [, , vw, vh] = (svg.getAttribute('viewBox') ?? '0 0 340 340').split(' ').map(Number)
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('width', String(vw * 2)); clone.setAttribute('height', String(vh * 2))
  // a standalone SVG image cannot see the page's CSS variables, so write their values in
  const markup = new XMLSerializer().serializeToString(clone).replace(/var\((--[\w-]+)\)/g, (_, n) => v(n))

  const [chart, headshot, logo] = await Promise.all([
    loadImg(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`),
    loadHeadshot(opts.playerId),
    loadImg(`https://a.espncdn.com/i/teamlogos/mlb/500/${SLUGS[opts.teamAbbr] ?? opts.teamAbbr.toLowerCase()}.png`),
  ])
  if (!chart) return

  const PAD = 16, IMG = 48, HEAD = 64, FOOT = 24
  const W = vw + PAD * 2, H = PAD + HEAD + vh + FOOT
  const canvas = document.createElement('canvas')
  canvas.width = W * 2; canvas.height = H * 2
  const ctx = canvas.getContext('2d')!; ctx.scale(2, 2)
  ctx.fillStyle = v('--color-surface'); ctx.fillRect(0, 0, W, H)

  if (headshot) {
    const side = Math.min(headshot.naturalWidth, headshot.naturalHeight)
    ctx.save(); ctx.beginPath(); ctx.arc(PAD + IMG / 2, PAD + IMG / 2, IMG / 2, 0, Math.PI * 2); ctx.clip()
    ctx.drawImage(headshot, (headshot.naturalWidth - side) / 2, 0, side, side, PAD, PAD, IMG, IMG); ctx.restore()
  }
  if (logo) ctx.drawImage(logo, W - PAD - IMG, PAD, IMG, IMG)

  const font = 'Helvetica, Arial, sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillStyle = v('--color-text'); ctx.font = `bold 17px ${font}`; ctx.fillText(opts.name, W / 2, PAD + 16)
  ctx.fillStyle = v('--color-muted'); ctx.font = `11px ${font}`; ctx.fillText(opts.subtitle, W / 2, PAD + 36)
  ctx.drawImage(chart, PAD, PAD + HEAD, vw, vh)
  ctx.textAlign = 'right'; ctx.font = `9px ${font}`; ctx.fillStyle = v('--color-muted')
  ctx.fillText('samalytics', W - PAD, H - FOOT / 2)

  withPhotoCredit(canvas, opts.playerId, v('--color-surface'), v('--color-muted')).toBlob(async blob => {
    if (!blob) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    } catch {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = opts.fileName; a.click()
      URL.revokeObjectURL(url)
    }
  }, 'image/png')
}
