# Nexus Trio website API

This Node.js API stores visitor-submitted testimonials in PostgreSQL. New entries remain pending until an authenticated website administrator approves them.

## Requirements

- Node.js 20 or newer
- PostgreSQL
- A frontend origin served over HTTPS in production

## Local setup

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `FRONTEND_ORIGIN`, and a random `SESSION_SECRET` of at least 32 characters.
2. To receive website inquiries by email, set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` to a sender address verified with Resend. The default destination is `hello@nexustrioconsulting.co.ke`; override it with `INQUIRY_TO_EMAIL` if needed. Consultation requests also copy `nicholas@nexustrioconsulting.co.ke` and `jacob@nexustrioconsulting.co.ke`; other inquiry types continue to go only to the configured destination. Inquiry emails include call and WhatsApp buttons for the enquirer when their submitted phone number includes a country code.
3. Generate a password hash for each moderator in an interactive terminal:

   ```powershell
   npm run hash-password -- owner@example.com
   ```

   Add each printed `{ "email", "passwordHash" }` object to `ADMIN_USERS_JSON`. The example includes two moderator slots; use only the website owner and website developer. Never store plain passwords in the environment or repository.
4. Install dependencies and initialize the schema:

   ```powershell
   npm install
   npm run migrate
   npm run dev
   ```

5. Run checks with `npm test`.

The API listens on port `3001` by default. `GET /` returns API service information, and `GET /healthz` checks database connectivity. The frontend defaults `VITE_API_URL` to `http://localhost:3001` for local development; set it to the deployed API origin when the API and website are hosted separately.

`POST /api/inquiries` emails submitted contact, service, and consultation requests through Resend; inquiry bodies are not stored in PostgreSQL. If Resend or its verified sender is not configured, the endpoint responds with a setup error rather than reporting a successful submission. Do not commit `.env` or share the Resend API key in frontend code.

## Production notes

- Use HTTPS, a strong unique `SESSION_SECRET`, and a PostgreSQL service with backups.
- Configure `FRONTEND_ORIGIN` to the exact HTTPS website origin.
- Configure `ADMIN_USERS_JSON` with distinct accounts and strong password hashes for the owner and developer.
- Set `NODE_ENV=production`; the session cookie is then Secure, HttpOnly, and SameSite=Lax.
- Configure the host's reverse proxy and persistent PostgreSQL service before accepting real visitor submissions.
- Do not put database credentials, password hashes, or session secrets in frontend variables or source control.
