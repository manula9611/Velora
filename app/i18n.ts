import { createContext, useContext } from 'react'
export const languages = ['English', 'සිංහල', 'தமிழ்'] as const
export type Language = (typeof languages)[number]
export function languageName(value?: string | null): Language {
  return languages.find((l) => l === value) ?? 'English'
}
export function languageCode(language: Language) {
  return language === 'සිංහල' ? 'si' : language === 'தமிழ்' ? 'ta' : 'en'
}
export const Locale = createContext<Language>('English')
export function useText() {
  const lang = useContext(Locale)
  return (s: string, values?: Record<string, string | number>) => {
    const text = translate(lang, s)
    return values ? formatMessage(text, values) : text
  }
}
export function formatMessage(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (key, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : key,
  )
}
let dictionary: Record<string, string[]> | undefined
export async function loadMessages() {
  if (!dictionary) dictionary = (await import('./messages.json')).default
}
function exact(s: string, index: number): string | undefined {
  return dictionary && Object.hasOwn(dictionary, s) ? dictionary[s][index] : undefined
}
export function translate(lang: string | undefined, key: string): string {
  if (!dictionary || !key || !lang || lang === 'English' || typeof key !== 'string') return key
  const n = lang === 'සිංහල' ? 0 : 1
  const lookup = (s: string) => exact(s, n)
  const full = lookup(key)
  if (full) return full
  const part = (s: string): string => {
    const trimmed = s.trim()
    if (!trimmed) return s
    const found = lookup(trimmed)
    if (found) return s.replace(trimmed, found)
    if (trimmed.startsWith('Unverified. ')) return lookup('Unverified.') + ' ' + part(trimmed.slice(12))
    if (trimmed.startsWith('Choose seats at '))
      return lookup('Choose seats at') + ' ' + part(trimmed.slice(16))
    if (trimmed.startsWith('Resolve '))
      return (
        lookup('Resolve') +
        ' ' +
        trimmed.split(' ')[1] +
        ' ' +
        part(trimmed.split(' ').slice(2).join(' '))
      )
    if (trimmed.includes(' → ')) return s.split(' → ').map(part).join(' → ')
    if (trimmed.endsWith(' cancelled')) return s.replace(/ cancelled$/, ' ' + lookup('Cancelled'))
    if (/^\d+ orders$/.test(trimmed)) return s.replace('orders', lookup('Bookings')!)
    if (trimmed.startsWith('Opens ')) return lookup('Opens') + ' ' + part(trimmed.slice(6))
    if (trimmed.includes(' / ')) return s.split(' / ').map(part).join(' / ')
    if (/^Row [A-P]$/.test(trimmed))
      return formatMessage(lookup('Row {letter}')!, { letter: trimmed.slice(-1) })
    if (/^\d+(?:\.5)? (seats left|seats off centre)$/.test(trimmed)) {
      const count = trimmed.split(' ')[0]
      return formatMessage(lookup(trimmed.replace(/^\d+(?:\.5)?/, '{count}'))!, { count })
    }
    if (/^\d+ (halls|sales)$/.test(trimmed))
      return s.replace(/^(\d+) (.+)$/, (_, v, k) => v + ' ' + lookup(k))
    if (trimmed.includes(' · ')) return s.split(' · ').map(part).join(' · ')
    if (/^\d+[dhm]( |$)/.test(trimmed))
      return s.replace(/(\d+)([dhm])/g, (_, count, unit) => {
        const key = unit === 'd' ? '{count}d' : unit === 'h' ? '{count}h' : '{count}m'
        return formatMessage(lookup(key)!, { count })
      })
    if (/^([A-Z][a-z]{2},? )?\d+ [A-Z][a-z]{2,3}( \d{4})?$/.test(trimmed))
      return s.replace(/[A-Z][a-z]{2,3}/g, (m) => lookup(m) || m)
    if (/^Hall \d+$/.test(trimmed)) return s.replace('Hall', lookup('Hall')!)
    if (/^LKR [\d,]+/.test(trimmed))
      return s.replace('LKR', lookup('LKR')!).replace(/ per pair$/, ' ' + lookup('per pair'))
    for (const label of [
      'Choose seats at',
      'Ticket QR for',
      'Remove',
      'Save',
      'Feature',
      'Artwork',
      'Archive',
      'Cancel',
      'Expected a whole number between',
      'Conflicts with',
      'Resolve',
      'Admitted',
      'Removed',
      'End sessions',
      'Suspend',
      'Restore',
      'Added',
      'Uploaded',
      'Screening cancelled',
      'New',
      'Restored',
      'Ended sessions',
    ]) {
      if (trimmed.startsWith(label + ' '))
        return s
          .replace(label, lookup(label) || label)
          .replace(' and ', ' ' + lookup('and') + ' ')
          .replace(
            /\. Hall clears (.+) at /,
            (_, date) => lookup('. Hall clears') + ' ' + part(date) + ' ' + lookup('at') + ' ',
          )
          .replace(' at ', ' ' + lookup('at') + ' ')
    }
    for (const label of [
      'is now showing.',
      '? This releases the seats.',
      ' filter.',
      'active screenings before closing.',
      'scheduled shows before changing the title, runtime or publication.',
    ]) {
      if (trimmed.endsWith(label)) return s.replace(label, lookup(label) || label)
    }
    return s
  }
  return part(key)
}
