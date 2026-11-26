import test from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword } from '../src/password.js'

test('password hashes verify only the matching password', async () => {
  const encoded = await hashPassword('a-strong-password')

  assert.match(encoded, /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/)
  assert.equal(await verifyPassword('a-strong-password', encoded), true)
  assert.equal(await verifyPassword('a-different-password', encoded), false)
})

test('password hashing rejects short passwords and malformed hashes', async () => {
  await assert.rejects(() => hashPassword('short'))
  assert.equal(await verifyPassword('password', 'not-a-hash'), false)
})
