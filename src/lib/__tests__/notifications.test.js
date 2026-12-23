import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { notificationLook, relativeTime } from '../notifications.js'

vi.mock('../../api/index.js', () => ({ api: {} }))
const { keyToBytes } = await import('../push.js')

describe('relativeTime', () => {
  const now = new Date(2026, 11, 24, 12, 0)
  const at = (...args) => relativeTime(new Date(...args), now)
  it('goes from minutes to a date', () => {
    expect(at(2026, 11, 24, 11, 59, 40)).toBe('Just now')
    expect(at(2026, 11, 24, 11, 45)).toBe('15 min ago')
    expect(at(2026, 11, 24, 9, 0)).toBe('3 h ago')
    expect(at(2026, 11, 23, 9, 0)).toBe('Yesterday')
    expect(at(2026, 11, 21, 9, 0)).toBe('3 days ago')
    expect(at(2026, 10, 2)).toBe('2 Nov')
    expect(at(2025, 10, 2)).toBe('2 Nov 2025')
  })
})

describe('notificationLook', () => {
  it('knows every type the database can create', () => {
    const sql = readFileSync('supabase/migrations/20261224000005_notifications.sql', 'utf8')
    const types = sql.match(/check \(type in \(([^)]*)\)/)[1].match(/[a-z_]+/g)
    expect(types).toHaveLength(17)
    for (const type of types.filter((t) => t !== 'general')) {
      expect(notificationLook(type), type).not.toBe(notificationLook('general'))
    }
  })
  it('falls back for an unknown type', () => expect(notificationLook('new_one')).toBe(notificationLook('general')))
})

describe('keyToBytes', () => {
  it('decodes base64url without padding', () => expect([...keyToBytes('-_8B')]).toEqual([251, 255, 1]))
})
