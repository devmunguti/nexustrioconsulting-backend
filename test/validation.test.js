import test from 'node:test'
import assert from 'node:assert/strict'
import { validateTestimonialSubmission } from '../src/validation.js'

test('submission validation trims fields and requires explicit publication consent', () => {
  const result = validateTestimonialSubmission({
    name: '  Amina Otieno ',
    role: ' Finance Manager ',
    organization: ' Example NGO ',
    quote: '  The team helped us understand our accounts. ',
    consent: true,
  })

  assert.deepEqual(result, {
    data: {
      name: 'Amina Otieno',
      role: 'Finance Manager',
      organization: 'Example NGO',
      quote: 'The team helped us understand our accounts.',
    },
  })
  assert.ok(validateTestimonialSubmission({ name: 'Amina', quote: 'A quote' }).error)
})

test('submission validation rejects missing consent and oversized text', () => {
  assert.ok(validateTestimonialSubmission({
    name: 'Amina',
    quote: 'A quote',
    consent: false,
  }).error)

  assert.ok(validateTestimonialSubmission({
    name: 'Amina',
    quote: 'x'.repeat(2001),
    consent: true,
  }).error)
})
