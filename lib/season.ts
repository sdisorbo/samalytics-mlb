// The season to show: last year's until opening day, then the new one.
const OPENING_DAY: Record<number, string> = { 2027: '03-24' } // from statsapi /seasons

export function currentSeason(now = new Date()): number {
  const year = now.getFullYear()
  const md = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return md >= (OPENING_DAY[year] ?? '03-25') ? year : year - 1
}
