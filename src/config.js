const PASSWORD_HASH_PATTERN = /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/

function requireValue(environment, name) {
  const value = environment[name]?.trim()
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

function parseAdminUsers(value) {
  let users
  try {
    users = JSON.parse(value)
  } catch {
    throw new Error('ADMIN_USERS_JSON must be valid JSON.')
  }

  if (!Array.isArray(users) || users.length < 1 || users.length > 10) {
    throw new Error('ADMIN_USERS_JSON must contain between 1 and 10 admin users.')
  }

  const emails = new Set()
  return users.map((user, index) => {
    const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : ''
    const passwordHash = typeof user?.passwordHash === 'string' ? user.passwordHash : ''

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || emails.has(email)) {
      throw new Error(`ADMIN_USERS_JSON entry ${index + 1} has an invalid or duplicate email.`)
    }
    if (!PASSWORD_HASH_PATTERN.test(passwordHash)) {
      throw new Error(`ADMIN_USERS_JSON entry ${index + 1} has an invalid password hash.`)
    }

    emails.add(email)
    return { email, passwordHash }
  })
}

export function loadConfig(environment = process.env) {
  const frontendOrigin = requireValue(environment, 'FRONTEND_ORIGIN')
  let parsedOrigin
  try {
    parsedOrigin = new URL(frontendOrigin)
  } catch {
    throw new Error('FRONTEND_ORIGIN must be a valid absolute URL.')
  }
  if (!['http:', 'https:'].includes(parsedOrigin.protocol)) {
    throw new Error('FRONTEND_ORIGIN must use HTTP or HTTPS.')
  }

  const sessionSecret = requireValue(environment, 'SESSION_SECRET')
  if (sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters long.')
  }

  const inquiryToEmail = environment.INQUIRY_TO_EMAIL?.trim() || 'info@nexustrioconsultancy.co.ke'
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(inquiryToEmail)) {
    throw new Error('INQUIRY_TO_EMAIL must be a valid email address.')
  }

  return {
    adminUsers: parseAdminUsers(requireValue(environment, 'ADMIN_USERS_JSON')),
    databaseUrl: requireValue(environment, 'DATABASE_URL'),
    frontendOrigin: parsedOrigin.origin,
    inquiryToEmail,
    isProduction: environment.NODE_ENV === 'production',
    port: Number(environment.PORT || 3001),
    resendApiKey: environment.RESEND_API_KEY?.trim() || null,
    resendFromEmail: environment.RESEND_FROM_EMAIL?.trim() || null,
    sessionSecret,
  }
}
