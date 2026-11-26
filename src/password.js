import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)
const SALT_BYTES = 16
const KEY_BYTES = 64

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('Admin passwords must be at least 12 characters long.')
  }

  const salt = randomBytes(SALT_BYTES).toString('hex')
  const key = await scrypt(password, salt, KEY_BYTES)
  return `scrypt$${salt}$${key.toString('hex')}`
}

export async function verifyPassword(password, encodedHash) {
  if (typeof password !== 'string' || typeof encodedHash !== 'string') return false

  const [algorithm, salt, storedHex, extra] = encodedHash.split('$')
  if (algorithm !== 'scrypt' || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(storedHex) || extra) {
    return false
  }

  const storedKey = Buffer.from(storedHex, 'hex')
  const suppliedKey = await scrypt(password, salt, KEY_BYTES)
  return timingSafeEqual(storedKey, suppliedKey)
}
