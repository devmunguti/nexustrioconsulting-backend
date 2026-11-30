import test from 'node:test'
import assert from 'node:assert/strict'
import { createAcknowledgmentEmail, createInquiryEmail, sendAcknowledgmentEmail, sendInquiryEmail, validateInquiry } from '../src/inquiries.js'

const config = {
  inquiryToEmail: 'info@nexustrioconsultancy.co.ke',
  resendApiKey: 're_test_secret',
  resendFromEmail: 'Nexus Trio Website <website@example.com>',
}

const validInquiry = {
  type: 'homepage',
  name: 'Amina Otieno',
  email: 'amina@example.com',
  phone: '+254700000000',
  service: 'Tax Advisory and Compliance',
  consent: true,
}

test('inquiry validation accepts a homepage enquiry and trims its fields', () => {
  const result = validateInquiry({
    ...validInquiry,
    name: '  Amina Otieno ',
    email: ' amina@example.com ',
  })

  assert.equal(result.data.name, 'Amina Otieno')
  assert.equal(result.data.email, 'amina@example.com')
  assert.equal(result.data.organization, '')
  assert.equal(result.data.message, '')
})

test('contact enquiries allow an optional phone and require an organization and message', () => {
  const validContact = validateInquiry({
    type: 'contact',
    fullName: 'Amina Otieno',
    email: 'amina@example.com',
    organization: 'Example NGO',
    service: 'NGO and Project Financial Management',
    message: 'We need help with our reports.',
    consent: true,
  })

  assert.equal(validContact.data.phone, '')
  assert.ok(validateInquiry({
    type: 'contact',
    fullName: 'Amina Otieno',
    email: 'amina@example.com',
    service: 'Accounting',
    consent: true,
  }).error)
})

test('quick enquiries need only a valid email and service, and reject a filled honeypot', () => {
  const enquiry = {
    type: 'quick-enquiry',
    email: 'client@example.com',
    service: 'VAT returns and refunds',
    message: 'Hello, I would like help with: VAT returns and refunds. Please contact me.',
    website: '',
  }
  const result = validateInquiry(enquiry)

  assert.equal(result.data.name, '')
  assert.equal(result.data.email, 'client@example.com')
  assert.equal(result.data.service, 'VAT returns and refunds')
  assert.ok(validateInquiry({ ...enquiry, email: 'not-an-email' }).error)
  assert.ok(validateInquiry({ ...enquiry, name: 'x'.repeat(101) }).error)
  assert.ok(validateInquiry({ ...enquiry, website: 'spam' }).error)
})

test('inquiry validation rejects missing consent, malformed email, and oversized text', () => {
  assert.ok(validateInquiry({ ...validInquiry, consent: false }).error)
  assert.ok(validateInquiry({ ...validInquiry, email: 'not-an-email' }).error)
  assert.ok(validateInquiry({ ...validInquiry, message: 'x'.repeat(3001) }).error)
})

test('notification escapes visitor text and only includes phone actions when configured', () => {
  const inquiry = {
    ...validInquiry,
    name: 'Amina <script>alert(1)</script>',
    message: '<img src=x onerror=alert(1)>',
  }
  const email = createInquiryEmail(inquiry, config)

  assert.equal(email.to[0], config.inquiryToEmail)
  assert.equal(email.cc, undefined)
  assert.equal(email.reply_to, inquiry.email)
  assert.match(email.html, /&lt;script&gt;/)
  assert.match(email.html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(email.html, /<img src=x/)
  assert.match(email.html, /mailto:amina@example\.com/)
  assert.doesNotMatch(email.html, /WhatsApp Nexus Trio|Call Nexus Trio/)
})

test('notification adds call and WhatsApp actions for the enquirer phone number', () => {
  const email = createInquiryEmail(validInquiry, config)

  assert.match(email.html, /href="tel:\+254700000000"/)
  assert.match(email.html, /href="https:\/\/wa\.me\/254700000000/)
  assert.match(email.html, /WhatsApp the enquirer/)
})

test('Resend request uses the configured recipient and reports provider failures', async () => {
  let requestUrl
  let requestOptions
  const response = await sendInquiryEmail(validInquiry, config, async (url, options) => {
    requestUrl = url
    requestOptions = options
    return { ok: true, json: async () => ({ id: 'email_test_id' }) }
  })

  assert.equal(requestUrl, 'https://api.resend.com/emails')
  assert.equal(requestOptions.headers.Authorization, 'Bearer re_test_secret')
  assert.equal(JSON.parse(requestOptions.body).to[0], config.inquiryToEmail)
  assert.equal(response.id, 'email_test_id')

  await assert.rejects(
    sendInquiryEmail(validInquiry, config, async () => ({
      ok: false,
      status: 401,
      text: async () => '{"message":"Invalid API key"}',
    })),
    /Resend returned 401: Invalid API key/,
  )
})

test('consultation bookings copy both team members while preserving the main inbox recipient', async () => {
  const consultation = {
    ...validInquiry,
    type: 'quick-enquiry',
    name: '',
    service: 'Consultation',
  }
  let emailPayload

  await sendInquiryEmail(consultation, config, async (_url, options) => {
    emailPayload = JSON.parse(options.body)
    return { ok: true, json: async () => ({ id: 'consultation_email_id' }) }
  })

  assert.deepEqual(emailPayload.to, [config.inquiryToEmail])
  assert.deepEqual(emailPayload.cc, [
    'muasanicholas@nexustrioconsulting.co.ke',
    'jacobkioko@nexustrioconsulting.co.ke',
  ])
})

test('acknowledgment email sends to the visitor and includes reference service', () => {
  const ack = createAcknowledgmentEmail(validInquiry, config)
  assert.equal(ack.to[0], validInquiry.email)
  assert.match(ack.html, /Enquiry Received/)
  assert.match(ack.html, /Tax Advisory and Compliance/)
  assert.match(ack.html, /Amina Otieno/)
  assert.match(ack.text, /Amina Otieno/)
})
