import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import session from 'express-session'
import connectPgSimple from 'connect-pg-simple'
import helmet from 'helmet'
import { sendAcknowledgmentEmail, sendInquiryEmail, validateInquiry } from './inquiries.js'
import { verifyPassword } from './password.js'
import { validateTestimonialSubmission } from './validation.js'

const PgSessionStore = connectPgSimple(session)
const SESSION_COOKIE = 'nexus.sid'
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000

function requireAllowedOrigin(frontendOrigin) {
  return (req, res, next) => {
    if (req.get('origin') !== frontendOrigin) {
      return res.status(403).json({ error: 'This request origin is not allowed.' })
    }
    return next()
  }
}

function requireAdmin(req, res, next) {
  if (!req.session.adminEmail) {
    return res.status(401).json({ error: 'Please sign in to continue.' })
  }
  return next()
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)
}

export function createApp({ pool, config }) {
  const app = express()
  const allowedOrigin = requireAllowedOrigin(config.frontendOrigin)
  const publicSubmitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many submissions. Please try again later.' },
  })
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Please try again later.' },
  })
  const inquiryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many enquiries. Please try again later.' },
  })

  if (config.isProduction) app.set('trust proxy', 1)

  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({
    origin: config.frontendOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Content-Type'],
  }))
  app.use(express.json({ limit: '16kb' }))
  app.use(session({
    name: SESSION_COOKIE,
    secret: config.sessionSecret,
    store: new PgSessionStore({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: true,
    }),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: config.isProduction,
      sameSite: 'lax',
      maxAge: SESSION_MAX_AGE_MS,
    },
  }))

  app.get('/', (_req, res) => {
    res.json({
      service: 'Nexus Trio Consulting API',
      status: 'running',
      healthCheck: '/healthz',
    })
  })

  app.get('/healthz', asyncRoute(async (_req, res) => {
    await pool.query('SELECT 1')
    res.json({ status: 'ok' })
  }))

  app.get('/api/testimonials', asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT id, name, role, organization, quote, created_at
       FROM testimonials
       WHERE status = 'approved'
       ORDER BY approved_at DESC
       LIMIT 50`,
    )
    res.set('Cache-Control', 'public, max-age=60')
    res.json({ testimonials: result.rows })
  }))

  app.post('/api/testimonials', publicSubmitLimiter, asyncRoute(async (req, res) => {
    const { data, error } = validateTestimonialSubmission(req.body)
    if (error) return res.status(400).json({ error })

    const result = await pool.query(
      `INSERT INTO testimonials (name, role, organization, quote)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [data.name, data.role, data.organization, data.quote],
    )
    res.status(201).json({
      id: result.rows[0].id,
      message: 'Thank you. Your testimonial has been received for review.',
    })
  }))

  app.post('/api/inquiries', inquiryLimiter, allowedOrigin, asyncRoute(async (req, res) => {
    const { data, error } = validateInquiry(req.body)
    if (error) return res.status(400).json({ error })

    if (!config.resendApiKey || !config.resendFromEmail) {
      return res.status(503).json({ error: 'Email delivery is not configured on the website yet. Please contact the website team.' })
    }

    try {
      await sendInquiryEmail(data, config)
    } catch (sendError) {
      console.error('Failed to send website enquiry through Resend:', sendError)
      return res.status(502).json({ error: 'We could not send your enquiry right now. Please try again.' })
    }

    try {
      await sendAcknowledgmentEmail(data, config)
    } catch (ackError) {
      console.warn('Could not send client acknowledgment email:', ackError.message)
    }

    return res.status(202).json({
      message: 'Thank you. Your enquiry has been sent to Nexus Trio Consulting. The team will contact you to discuss next steps.',
    })
  }))

  app.post('/api/admin/login', loginLimiter, allowedOrigin, asyncRoute(async (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    const admin = config.adminUsers.find((user) => user.email === email)
    const passwordMatches = await verifyPassword(password, admin?.passwordHash || '')

    if (!admin || !passwordMatches) {
      return res.status(401).json({ error: 'Email or password is incorrect.' })
    }

    req.session.regenerate((error) => {
      if (error) return next(error)
      req.session.adminEmail = admin.email
      req.session.save((saveError) => {
        if (saveError) return next(saveError)
        return res.json({ admin: { email: admin.email } })
      })
    })
  }))

  app.post('/api/admin/logout', allowedOrigin, requireAdmin, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error)
      res.clearCookie(SESSION_COOKIE, {
        httpOnly: true,
        secure: config.isProduction,
        sameSite: 'lax',
      })
      res.status(204).end()
    })
  })

  app.get('/api/admin/session', requireAdmin, (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.json({ admin: { email: req.session.adminEmail } })
  })

  app.get('/api/admin/testimonials', requireAdmin, asyncRoute(async (_req, res) => {
    const result = await pool.query(
      `SELECT id, name, role, organization, quote, status, created_at, reviewed_at
       FROM testimonials
       ORDER BY created_at DESC
       LIMIT 200`,
    )
    res.set('Cache-Control', 'no-store')
    res.json({ testimonials: result.rows })
  }))

  app.patch('/api/admin/testimonials/:id', allowedOrigin, requireAdmin, asyncRoute(async (req, res) => {
    const status = req.body?.status
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Choose approved or rejected.' })
    }

    const result = await pool.query(
      `UPDATE testimonials
       SET status = $1, reviewed_at = NOW(), approved_at = CASE WHEN $1 = 'approved' THEN NOW() ELSE NULL END
       WHERE id = $2
       RETURNING id, status`,
      [status, req.params.id],
    )
    if (result.rowCount === 0) return res.status(404).json({ error: 'Testimonial not found.' })
    res.json({ testimonial: result.rows[0] })
  }))

  app.use((error, _req, res, _next) => {
    console.error('Request failed:', error)
    if (res.headersSent) return
    res.status(500).json({ error: 'The request could not be completed. Please try again later.' })
  })

  return app
}
