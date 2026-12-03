import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const KEY_LENGTH = 64
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 128

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, KEY_LENGTH, SCRYPT_OPTIONS).toString('hex')
  return `scrypt$v1$${salt}$${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, version, salt, encoded] = stored.split('$')
  if (scheme !== 'scrypt' || version !== 'v1' || !salt || !encoded) return false
  try {
    const expected = Buffer.from(encoded, 'hex')
    const actual = scryptSync(password, salt, expected.length, SCRYPT_OPTIONS)
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}
