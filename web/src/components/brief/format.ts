/** Format pay the way readers of that currency expect (INR uses lakh grouping: ₹15,75,000). */
const LOCALE: Record<string, string> = {
  INR: 'en-IN', GBP: 'en-GB', USD: 'en-US', CAD: 'en-CA', AUD: 'en-AU', NZD: 'en-NZ', SGD: 'en-SG',
  ZAR: 'en-ZA', EUR: 'en-IE', CHF: 'de-CH', PLN: 'pl-PL', BRL: 'pt-BR', MXN: 'es-MX',
}

export const money = (n: number | null, cur: string) =>
  n == null ? '—' : new Intl.NumberFormat(LOCALE[cur], { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n)

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}
