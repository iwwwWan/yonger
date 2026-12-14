const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`
}

/** YYYY-MM-DD */
export function toDateStr(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** MM月DD日 */
export function toCnDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return dateStr
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function weekdayCn(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return ''
  return WEEKDAYS[d.getDay()]
}

export function todayStr(): string {
  return toDateStr(new Date())
}

export function formatPrice(price: number): string {
  if (price % 100 === 0) return `${price / 100}`
  return (price / 100).toFixed(2)
}

/** 距离到期天数，负数表示已过期 */
export function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T23:59:59`).getTime()
  if (Number.isNaN(target)) return 0
  return Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000))
}

export function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}
