import { stdin, stdout } from 'node:process'
import { hashPassword } from '../src/password.js'

function readHiddenPassword(prompt) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
      reject(new Error('Run this command in an interactive terminal so the password is not echoed.'))
      return
    }

    let password = ''
    stdout.write(prompt)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')

    const onData = (character) => {
      if (character === '\u0003') {
        cleanup()
        reject(new Error('Password entry cancelled.'))
        return
      }
      if (character === '\r' || character === '\n') {
        cleanup()
        resolve(password)
        return
      }
      if (character === '\u007f' || character === '\b') {
        password = password.slice(0, -1)
        return
      }
      password += character
    }

    function cleanup() {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.removeListener('data', onData)
      stdout.write('\n')
    }

    stdin.on('data', onData)
  })
}

const email = process.argv[2]?.trim().toLowerCase()
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run hash-password -- admin@example.com')
  process.exitCode = 1
} else {
  try {
    const password = await readHiddenPassword('Password (minimum 12 characters): ')
    const passwordHash = await hashPassword(password)
    console.log(JSON.stringify({ email, passwordHash }))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
