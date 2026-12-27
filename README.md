# Goal Achiever

Personal study planner and bilingual PDF question practice workspace built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma + MongoDB**, and the **Google Gemini API (`gemini-2.5-flash`)**.

## Core Features

- **Daily Study Planner & History:** Timezone-aware daily task lists (`YYYY-MM-DD`), Today / Tomorrow / date-picker planning, priority rails, tag/target metadata, optimistic check-off, and unfinished task carry-over.
- **Completion Calendar & 12-Week Heatmap:** Green checkmark completion tracking, partial-day progress bars, clickable date drawer with both tasks and practiced question sets, and real streak/accuracy metrics.
- **Chunked PDF / Text Extraction:** Splits large coaching PDFs (up to `100 MB` / `200` pages) into overlapping page batches with Gemini structured JSON output, automatic 429 rate-limit queueing/backoff, deduplication, bilingual Hindi/English preservation, and separate Concept Sheet extraction.
- **Distraction-Free Study Environment:** KaTeX + Devanagari rendering, `EN / HI / Both` toggle, auto-advance on correct answers (`Auto-next` toggle + `Stay` cancel), pausable per-question timer, question palette with sub-topic/status filters, personal notes, and DB-cached Gemini Tutor (`Explain Step-by-Step`, `1-Line Short Trick`, `Ask a Doubt`).

## Daily Motivation

> *"Consistency beats intensity when the horizon is long."*

Goal Achiever displays one rotating daily discipline quote on `/dashboard` (deterministic by local calendar date, zero extra API calls).

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in:
   - `DATABASE_URL` — MongoDB connection string (including database name)
   - `SESSION_SECRET` — random 32+ character secret
   - `GEMINI_API_KEY` — server-side Google AI Studio API key
3. Push schema & indexes to MongoDB:
   ```bash
   npx prisma db push
   ```
4. Run locally:
   ```bash
   npm run dev
   ```
   For production speed:
   ```bash
   npm run build
   npm start
   ```

## Security

- Passwords hashed with `bcryptjs` (cost 12); DB-backed revocable/rotatable `HttpOnly` sessions signed with Web Crypto HS256 JWTs.
- Strict `userId` scoping on every query, CSRF Origin checks on state-changing API routes, Zod validation, per-user rate limiting, `%PDF-` magic-byte upload validation, `rehype-sanitize` + KaTeX `trust: false`, and strict CSP/security headers.
- Never commit `.env`.
