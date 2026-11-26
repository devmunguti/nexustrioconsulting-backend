const limits = {
  name: 100,
  organization: 160,
  quote: 2000,
  role: 120,
}

function cleanText(value, field, maxLength, required = false) {
  if (typeof value !== 'string') return required ? null : ''
  const cleaned = value.trim()
  if ((required && !cleaned) || cleaned.length > maxLength || cleaned.includes('\u0000')) return null
  return cleaned
}

export function validateTestimonialSubmission(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Please check the form and try again.' }
  }

  const name = cleanText(body.name, 'name', limits.name, true)
  const role = cleanText(body.role, 'role', limits.role)
  const organization = cleanText(body.organization, 'organization', limits.organization)
  const quote = cleanText(body.quote, 'quote', limits.quote, true)

  if (!name || !role || !organization || !quote || body.consent !== true) {
    return { error: 'Please provide a name and testimonial, and confirm permission to publish it.' }
  }

  return { data: { name, role, organization, quote } }
}
