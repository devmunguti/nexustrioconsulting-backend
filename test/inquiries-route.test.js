import test from 'node:test'
import assert from 'node:assert/strict'
import { Pool } from 'pg'
import { createApp } from '../src/app.js'

test('root endpoint identifies the API and links to its health check', async () => {
  const pool = new Pool({ connectionString: 'postgres://test:test@127.0.0.1:6543/test' })
  const app = createApp({
    pool,
    config: {
      adminUsers: [],
      databaseUrl: 'postgres://test:test@127.0.0.1:6543/test',
      frontendOrigin: 'http://localhost:5173',
      isProduction: false,
      port: 3001,
      sessionSecret: 'test-secret-with-more-than-thirty-two-characters',
    },
  })
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise((resolve) => server.once('listening', resolve))
    const response = await fetch(`http://127.0.0.1:${server.address().port}/`)

    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      service: 'Nexus Trio Consulting API',
      status: 'running',
      healthCheck: '/healthz',
    })
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    await pool.end()
  }
})

test('inquiry endpoint returns a setup error instead of claiming an email was sent', async () => {
  const origin = 'http://localhost:5173'
  const pool = new Pool({ connectionString: 'postgres://test:test@127.0.0.1:6543/test' })
  const app = createApp({
    pool,
    config: {
      adminUsers: [],
      databaseUrl: 'postgres://test:test@127.0.0.1:6543/test',
      frontendOrigin: origin,
      inquiryToEmail: 'hello@nexustrioconsulting.co.ke',
      isProduction: false,
      port: 3001,
      resendApiKey: null,
      resendFromEmail: null,
      sessionSecret: 'test-secret-with-more-than-thirty-two-characters',
    },
  })
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise((resolve) => server.once('listening', resolve))
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/inquiries`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'quick-enquiry',
        email: 'amina@example.com',
        service: 'VAT returns and refunds',
        message: 'Hello, I would like help with: VAT returns and refunds. Please contact me.',
        website: '',
      }),
    })

    assert.equal(response.status, 503)
    assert.match((await response.json()).error, /Email delivery is not configured/)
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    await pool.end()
  }
})

test('inquiry endpoint confirms success only after Resend accepts the message', async () => {
  const origin = 'http://localhost:5173'
  const pool = new Pool({ connectionString: 'postgres://test:test@127.0.0.1:6543/test' })
  const app = createApp({
    pool,
    config: {
      adminUsers: [],
      businessPhone: null,
      databaseUrl: 'postgres://test:test@127.0.0.1:6543/test',
      frontendOrigin: origin,
      inquiryToEmail: 'hello@nexustrioconsulting.co.ke',
      isProduction: false,
      port: 3001,
      resendApiKey: 're_test_secret',
      resendFromEmail: 'Nexus Trio Website <website@example.com>',
      sessionSecret: 'test-secret-with-more-than-thirty-two-characters',
    },
  })
  const server = app.listen(0, '127.0.0.1')
  const originalFetch = globalThis.fetch
  const fetchApi = globalThis.fetch
  const sentEmails = []
  globalThis.fetch = async (_url, options) => {
    sentEmails.push(JSON.parse(options.body))
    return { ok: true, json: async () => ({ id: 'email_test_id' }) }
  }

  try {
    await new Promise((resolve) => server.once('listening', resolve))
    const response = await fetchApi(`http://127.0.0.1:${server.address().port}/api/inquiries`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'quick-enquiry',
        email: 'amina@example.com',
        service: 'VAT returns and refunds',
        message: 'Hello, I would like help with: VAT returns and refunds. Please contact me.',
        website: '',
      }),
    })

    assert.equal(response.status, 202)
    assert.match((await response.json()).message, /has been sent/)
    const inquiryEmail = sentEmails.find((e) => e.to[0] === 'hello@nexustrioconsulting.co.ke')
    const ackEmail = sentEmails.find((e) => e.to[0] === 'amina@example.com')
    assert.ok(inquiryEmail, 'Team notification email was sent')
    assert.ok(ackEmail, 'Client confirmation email was sent')
    assert.equal(inquiryEmail.to[0], 'hello@nexustrioconsulting.co.ke')
    assert.equal(inquiryEmail.reply_to, 'amina@example.com')
    assert.match(inquiryEmail.subject, /VAT returns and refunds/)
    assert.match(inquiryEmail.html, /Reply by email/)
    assert.doesNotMatch(inquiryEmail.html, /WhatsApp Nexus Trio|Call Nexus Trio/)
    assert.match(ackEmail.html, /Enquiry Received/)
  } finally {
    globalThis.fetch = originalFetch
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    await pool.end()
  }
})
