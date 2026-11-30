import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ASSETS_DIR = path.resolve(__dirname, '../assets')

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/
const INQUIRY_TYPES = new Set(['homepage', 'contact', 'services', 'consultation', 'quick-enquiry'])
const CONSULTATION_NOTIFICATION_RECIPIENTS = [
  'muasanicholas@nexustrioconsulting.co.ke',
  'jacobkioko@nexustrioconsulting.co.ke',
]

function loadAssetBase64(filename) {
  try {
    const filePath = path.join(ASSETS_DIR, filename)
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath).toString('base64')
    }
  } catch {
    // Graceful fallback if filesystem cannot be read
  }
  return null
}

const ICON_BASE64 = loadAssetBase64('nexus-trio-icon.png')
const LOGO_BASE64 = loadAssetBase64('nexus-trio-logo-landscape.png')

function cleanText(value, maxLength, required = false) {
  if (typeof value !== 'string') return required ? null : ''
  const cleaned = value.trim()
  if (
    (required && !cleaned)
    || cleaned.length > maxLength
    || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(cleaned)
  ) {
    return null
  }
  return cleaned
}

export function validateInquiry(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Please check the form and try again.' }
  }

  const type = cleanText(body.type, 30, true)
  const isQuickEnquiry = type === 'quick-enquiry'
  const name = cleanText(body.name || body.fullName, 100, !isQuickEnquiry)
  const email = cleanText(body.email, 254, true)
  const phone = cleanText(body.phone, 40)
  const organization = cleanText(body.organization || body.company, 160)
  const service = cleanText(body.service, 160, true)
  const message = cleanText(body.message || body.notes, 3000)
  const turnover = cleanText(body.turnover, 120)
  const preferredDate = cleanText(body.preferredDate, 120)
  const preferredTime = cleanText(body.preferredTime, 120)
  const honeypot = cleanText(body.website, 120)
  const requiresOrganization = type === 'contact' || type === 'consultation'
  const requiresPhone = type !== 'contact' && !isQuickEnquiry
  const requiresMessage = type === 'contact'

  if (
    !INQUIRY_TYPES.has(type)
    || name === null
    || (!isQuickEnquiry && !name)
    || !email
    || !EMAIL_PATTERN.test(email)
    || phone === null
    || organization === null
    || message === null
    || turnover === null
    || preferredDate === null
    || preferredTime === null
    || (requiresPhone && !phone)
    || (requiresOrganization && !organization)
    || !service
    || (requiresMessage && !message)
    || (!isQuickEnquiry && body.consent !== true)
    || (isQuickEnquiry && (honeypot === null || honeypot !== ''))
  ) {
    return {
      error: isQuickEnquiry
        ? 'Please provide a valid email address and service interest.'
        : 'Please provide your contact details, service interest, and consent to be contacted.',
    }
  }

  return {
    data: {
      type,
      name,
      email,
      phone,
      organization,
      service,
      message,
      turnover,
      preferredDate,
      preferredTime,
    },
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

function emailValue(value) {
  return value ? escapeHtml(value).replace(/\r?\n/g, '<br>') : 'Not provided'
}

function getAttachments() {
  const attachments = []
  if (ICON_BASE64) {
    attachments.push({
      filename: 'nexus-trio-icon.png',
      content: ICON_BASE64,
      content_id: 'nexus-icon',
      disposition: 'inline',
    })
  }
  if (LOGO_BASE64) {
    attachments.push({
      filename: 'nexus-trio-logo-landscape.png',
      content: LOGO_BASE64,
      content_id: 'nexus-logo',
      disposition: 'inline',
    })
  }
  return attachments
}

/**
 * 1. Team Notification Email (sent to Nexus Trio Consulting)
 */
export function createInquiryEmail(inquiry, config) {
  const subject = `Website enquiry: ${inquiry.service}${inquiry.name ? ` - ${inquiry.name}` : ''}`.replace(/[\r\n]/g, ' ')
  const isConsultation = inquiry.type === 'consultation'
    || inquiry.service?.trim().toLowerCase() === 'consultation'
  const replyHref = `mailto:${inquiry.email}`
  const rawPhone = inquiry.phone || ''
  const whatsappNumber = rawPhone.replace(/\D/g, '')
  const hasInternationalPhone = /^[1-9]\d{7,14}$/.test(whatsappNumber)
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello ${inquiry.name}, I'm following up on your enquiry about ${inquiry.service}.`)}`
    : ''

  const fields = [
    ['Name', inquiry.name],
    ['Email', inquiry.email],
    ['Phone', inquiry.phone],
    ['Organisation', inquiry.organization],
    ['Service', inquiry.service],
    ['Enquiry', inquiry.message],
    ['Turnover / grant portfolio', inquiry.turnover],
    ['Preferred date', inquiry.preferredDate],
    ['Preferred time', inquiry.preferredTime],
    ['Form', inquiry.type ? inquiry.type.toUpperCase() : 'WEBSITE'],
  ]

  const tableRows = fields
    .filter(([, value]) => value)
    .map(([label, value], index) => {
      const bg = index % 2 === 0 ? '#ffffff' : '#f8fafc'
      return `<tr style="background-color:${bg}"><th align="left" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#475569;width:34%;vertical-align:top">${escapeHtml(label)}</th><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;line-height:1.5">${emailValue(value)}</td></tr>`
    })
    .join('')

  const actions = [
    `<a href="${escapeHtml(replyHref)}" style="display:inline-block;margin:6px 8px 6px 0;padding:11px 18px;border-radius:6px;background:#123b62;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700">Reply by email</a>`,
    ...(hasInternationalPhone ? [`<a href="tel:+${escapeHtml(whatsappNumber)}" style="display:inline-block;margin:6px 8px 6px 0;padding:11px 18px;border-radius:6px;background:#d7ad30;color:#0a233c;text-decoration:none;font-size:13px;font-weight:700">Call the enquirer</a>`] : []),
    ...(hasInternationalPhone ? [`<a href="${escapeHtml(whatsappHref)}" target="_blank" style="display:inline-block;margin:6px 8px 6px 0;padding:11px 18px;border-radius:6px;background:#168b52;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700">WhatsApp the enquirer</a>`] : []),
  ].join('')

  const text = [
    'New website enquiry for Nexus Trio Consulting',
    '',
    ...fields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
    '',
    `Reply by email: ${replyHref}`,
    ...(hasInternationalPhone ? [`Call the enquirer: tel:+${whatsappNumber}`] : []),
    ...(hasInternationalPhone ? [`WhatsApp the enquirer: ${whatsappHref}`] : []),
  ].join('\n')

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:32px 12px;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2b2f36">
  <div style="max-width:620px;margin:0 auto;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 8px 30px rgba(10,35,60,0.08);border:1px solid #e2e8f0">
    <div style="background-color:#0a233c;padding:32px 24px 28px;text-align:center">
      <img src="cid:nexus-icon" alt="Nexus Trio Consulting" width="58" height="58" style="display:block;margin:0 auto 12px;border-radius:50%;border:2px solid #d7ad30">
      <div style="color:#d7ad30;font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;margin-bottom:6px">Nexus Trio Consulting</div>
      <h1 style="color:#ffffff;font-size:22px;font-weight:700;margin:0 0 6px">New Website Enquiry</h1>
      <p style="color:#cbd5e1;font-size:13px;margin:0">A prospective client has submitted an inquiry through the website.</p>
    </div>

    <div style="background-color:#123b62;padding:12px 24px;border-bottom:3px solid #d7ad30;text-align:center">
      <span style="color:#f3e8bc;font-size:14px">Service Requested: <strong style="color:#ffffff">${escapeHtml(inquiry.service || 'General Enquiry')}</strong></span>
    </div>

    <div style="padding:28px 32px 20px">
      <h2 style="font-size:16px;font-weight:700;color:#0a233c;margin:0 0 16px;border-bottom:2px solid #f1f5f9;padding-bottom:8px">Client &amp; Enquiry Details</h2>
      
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden" cellpadding="0" cellspacing="0">
        <tbody>
          ${tableRows}
        </tbody>
      </table>

      <h3 style="font-size:14px;font-weight:700;color:#0a233c;margin:28px 0 4px">Quick Actions</h3>
      <p style="font-size:12px;color:#64748b;margin:0 0 14px">Contact the enquirer directly via email, phone, or WhatsApp:</p>
      <div style="text-align:left;margin-bottom:8px">
        ${actions}
      </div>
    </div>

    <div style="background-color:#f8fafc;padding:24px 32px 28px;text-align:center;border-top:1px solid #e2e8f0">
      <img src="cid:nexus-logo" alt="Nexus Trio Consulting" width="200" style="display:block;margin:0 auto 14px;max-width:200px;height:auto">
      <div style="font-size:12px;font-weight:600;color:#123b62;margin-bottom:4px">Financial, Tax &amp; Management Advisory Excellence</div>
      <div style="font-size:12px;color:#64748b;margin-bottom:12px">
        Nairobi, Kenya &bull; <a href="mailto:info@nexustrioconsultancy.co.ke" style="color:#123b62;text-decoration:underline">info@nexustrioconsultancy.co.ke</a>
      </div>
      <p style="font-size:11px;color:#94a3b8;line-height:16px;margin:0">
        This notification was generated automatically from the website contact and booking system. Please handle client data in accordance with data privacy regulations.
      </p>
    </div>
  </div>
</body>
</html>`

  const attachments = getAttachments()

  return {
    from: config.resendFromEmail,
    to: [config.inquiryToEmail],
    ...(isConsultation ? { cc: CONSULTATION_NOTIFICATION_RECIPIENTS } : {}),
    reply_to: inquiry.email,
    subject,
    html,
    text,
    ...(attachments.length > 0 ? { attachments } : {}),
  }
}

/**
 * 2. Client Acknowledgment / Confirmation Email (sent to the visitor)
 */
export function createAcknowledgmentEmail(inquiry, config) {
  const subject = `We have received your enquiry: ${inquiry.service} - Nexus Trio Consulting`.replace(/[\r\n]/g, ' ')
  const clientName = inquiry.name || 'Valued Client'
  const supportEmail = 'nexustrioconsultancy@gmail.com'
  const websiteUrl = config.frontendOrigin || 'https://nexustrioconsultancy.co.ke'

  const fields = [
    ['Service Requested', inquiry.service],
    inquiry.organization ? ['Organisation', inquiry.organization] : null,
    inquiry.preferredDate ? ['Preferred Date', inquiry.preferredDate] : null,
    inquiry.preferredTime ? ['Preferred Time', inquiry.preferredTime] : null,
    inquiry.message ? ['Your Notes', inquiry.message] : null,
  ].filter(Boolean)

  const summaryRows = fields
    .map(([label, value], index) => {
      const bg = index % 2 === 0 ? '#ffffff' : '#f8fafc'
      return `<tr style="background-color:${bg}"><th align="left" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#475569;width:34%;vertical-align:top">${escapeHtml(label)}</th><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;line-height:1.5">${emailValue(value)}</td></tr>`
    })
    .join('')

  const text = [
    `Dear ${clientName},`,
    '',
    `Thank you for reaching out to Nexus Trio Consulting regarding "${inquiry.service}".`,
    'We have received your enquiry and our consulting team is currently reviewing your details.',
    'A senior advisor will contact you within 24 business hours to discuss your objectives.',
    '',
    'Summary of your enquiry:',
    ...fields.map(([label, value]) => `- ${label}: ${value}`),
    '',
    `If you have urgent questions, you can reach us at ${supportEmail}.`,
    '',
    'Warm regards,',
    'Nexus Trio Consulting Team',
    websiteUrl,
  ].join('\n')

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:32px 12px;background-color:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2b2f36">
  <div style="max-width:620px;margin:0 auto;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 8px 30px rgba(10,35,60,0.08);border:1px solid #e2e8f0">
    <div style="background-color:#0a233c;padding:32px 24px 28px;text-align:center">
      <img src="cid:nexus-icon" alt="Nexus Trio Consulting" width="58" height="58" style="display:block;margin:0 auto 12px;border-radius:50%;border:2px solid #d7ad30">
      <div style="color:#d7ad30;font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;margin-bottom:6px">Nexus Trio Consulting</div>
      <h1 style="color:#ffffff;font-size:22px;font-weight:700;margin:0 0 6px">Enquiry Received</h1>
      <p style="color:#cbd5e1;font-size:13px;margin:0">Thank you for contacting us. We will be in touch shortly.</p>
    </div>

    <div style="background-color:#123b62;padding:12px 24px;border-bottom:3px solid #d7ad30;text-align:center">
      <span style="color:#f3e8bc;font-size:14px">Reference Service: <strong style="color:#ffffff">${escapeHtml(inquiry.service || 'General Consultation')}</strong></span>
    </div>

    <div style="padding:28px 32px 20px">
      <h2 style="font-size:18px;font-weight:700;color:#0a233c;margin:0 0 14px">Dear ${escapeHtml(clientName)},</h2>
      <p style="font-size:14px;line-height:22px;color:#334155;margin:0 0 14px">
        Thank you for reaching out to <strong>Nexus Trio Consulting</strong>. We have successfully received your enquiry and our advisory team is currently reviewing your details.
      </p>
      <p style="font-size:14px;line-height:22px;color:#334155;margin:0 0 20px">
        A senior advisor will contact you within <strong>24 business hours</strong> to discuss your objectives and outline how our team can assist you.
      </p>

      <h3 style="font-size:15px;font-weight:700;color:#0a233c;margin:24px 0 12px;border-bottom:2px solid #f1f5f9;padding-bottom:8px">Summary of Your Enquiry</h3>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;margin-bottom:20px" cellpadding="0" cellspacing="0">
        <tbody>
          ${summaryRows}
        </tbody>
      </table>

      <div style="background-color:#f8fafc;border-left:4px solid #d7ad30;padding:12px 16px;border-radius:4px;margin:20px 0">
        <div style="font-size:13px;font-weight:700;color:#0a233c;margin-bottom:4px">Need urgent assistance?</div>
        <div style="font-size:13px;color:#475569;line-height:18px">
          If your request is time-sensitive, feel free to reply directly to this email or reach us at <a href="mailto:${supportEmail}" style="color:#123b62;text-decoration:underline;font-weight:600">${supportEmail}</a>.
        </div>
      </div>

      <div style="text-align:center;margin:24px 0 12px">
        <a href="${escapeHtml(websiteUrl)}" target="_blank" style="display:inline-block;padding:12px 24px;border-radius:6px;background-color:#123b62;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700">
          Visit Nexus Trio Consulting
        </a>
      </div>
    </div>

    <div style="background-color:#f8fafc;padding:24px 32px 28px;text-align:center;border-top:1px solid #e2e8f0">
      <img src="cid:nexus-logo" alt="Nexus Trio Consulting" width="190" style="display:block;margin:0 auto 14px;max-width:190px;height:auto">
      <div style="font-size:12px;font-weight:600;color:#123b62;margin-bottom:4px">Financial, Tax &amp; Management Advisory Excellence</div>
      <div style="font-size:12px;color:#64748b;margin-bottom:12px">
        Nairobi, Kenya &bull; <a href="mailto:${supportEmail}" style="color:#123b62;text-decoration:underline">${supportEmail}</a>
      </div>
      <p style="font-size:11px;color:#94a3b8;line-height:16px;margin:0">
        This confirmation was sent to ${escapeHtml(inquiry.email)} regarding your website enquiry. If you did not make this request, please disregard this email.
      </p>
    </div>
  </div>
</body>
</html>`

  const attachments = getAttachments()

  return {
    from: config.resendFromEmail,
    to: [inquiry.email],
    reply_to: config.inquiryToEmail || supportEmail,
    subject,
    html,
    text,
    ...(attachments.length > 0 ? { attachments } : {}),
  }
}

export async function sendInquiryEmail(inquiry, config, fetchImplementation = fetch) {
  const response = await fetchImplementation('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createInquiryEmail(inquiry, config)),
    signal: AbortSignal.timeout(10000),
  })

  if (!response.ok) {
    const responseText = await response.text()
    let providerMessage = responseText.slice(0, 300)
    try {
      const payload = JSON.parse(responseText)
      providerMessage = payload.message || payload.error || providerMessage
    } catch {
      providerMessage = providerMessage || response.statusText
    }
    throw new Error(`Resend returned ${response.status}: ${providerMessage}`)
  }

  return response.json()
}

export async function sendAcknowledgmentEmail(inquiry, config, fetchImplementation = fetch) {
  const response = await fetchImplementation('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createAcknowledgmentEmail(inquiry, config)),
    signal: AbortSignal.timeout(10000),
  })

  if (!response.ok) {
    const responseText = await response.text()
    let providerMessage = responseText.slice(0, 300)
    try {
      const payload = JSON.parse(responseText)
      providerMessage = payload.message || payload.error || providerMessage
    } catch {
      providerMessage = providerMessage || response.statusText
    }
    throw new Error(`Resend returned ${response.status}: ${providerMessage}`)
  }

  return response.json()
}
