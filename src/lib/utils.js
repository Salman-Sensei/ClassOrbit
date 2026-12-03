import clsx from 'clsx'
import { twMerge } from 'tailwind-merge'

// clsx joins class names; twMerge lets a later class (w-44) beat an earlier one (w-full).
export const cn = (...args) => twMerge(clsx(...args))

/** Same course title -> same highlighter hue, everywhere (grid, print, reports). */
export function courseHue(title = '') {
  let hash = 0
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) | 0
  // hues that stay readable as pens: skip the muddy 60-110 band a little
  const hues = [8, 24, 38, 52, 130, 158, 176, 194, 212, 238, 262, 286, 316, 342]
  return hues[Math.abs(hash) % hues.length]
}

export const initials = (name = '') =>
  name.replace(/\(.*\)/, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')

export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`

export const errorMessage = (e) => (e instanceof Error ? e.message : String(e))
