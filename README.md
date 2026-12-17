# ContentFlow OS

An autonomous social media content planner, creative studio, and multi-platform auto-publisher built with **Next.js 15**, **TypeScript**, **Tailwind CSS v4**, **FFmpeg**, and optional **Supabase / PostgreSQL** persistence.

Enter any business or website URL and ContentFlow OS analyzes live trends, blends cultural moments, curates strictly unique Pinterest-style visuals, builds a full month of Reels, Carousels, Static Posts, and Stories, lets you review/remake/undo or render **1080×1920 H.264 `.mp4`** videos on the server, and auto-shares across **6 active social channels** (**Instagram**, **Pinterest**, **YouTube Shorts**, **LinkedIn**, **X**, and **Facebook**).

---

## Key Features

### 1. Editorial 3D Content Globe & Live Drag-and-Drop Calendar
- **Real Live Calendar**: Synced to the current month/year with accurate 28/29/30/31-day grids, today highlight, `< YYYY >` month switcher, and split `1–16` / `17–end` calendars.
- **Interactive 3D Content Globe**: 60fps orbiting tile sphere with flying-card sort animation and rich hover post + caption previews.
- **Drag-and-Drop Rescheduling**: Drag any calendar tile onto an empty slot to move it, or drop it onto an occupied slot to swap positions — persisted automatically via `POST /api/assets/[id]/move`.
- **Clickable Live KPIs**: Jump directly into Reels, Carousels, Statics, Stories, or Total review queues from the top counters.

### 2. Live Trend Radar & Pop-Culture Moment Blending
- Scans **Google News RSS**, **Reddit**, and **Google Trends** in real time for your business industry.
- Blends current cultural moments (e.g., blockbuster movie drops, GTA 6, viral audio trends) with business-specific product angles so every day of the month has a **100% unique hook and zero duplicate photos**.
- Curates vertical visuals via Pinterest / Openverse / Wikimedia through a same-origin SSRF-guarded media proxy (`/api/media/proxy`).

### 3. `Social-growth` AI Production Engine & Editorial Copy Gate
- **5 Built-In Playbooks** (`src/playbooks/{brand_profile,editor,month_plan,post,reel}.md`) enforce sharp, human copy without AI-tell filler or fabricated claims.
- **Automated Editorial Quality Gate** scores every asset (`0–100`), highlights issues, and offers 1-click **Audit & Polish Copy** across all 6 platforms.
- **External AI Media Integrations** (configured in **Share → Vault** or `.env`):
  - **OpenAI (`gpt-image-1` / Chat)** & **AI Gateway** for LLM copywriting and bespoke photography.
  - **Google Flow Automator (Veo)** for real AI motion video clips (`aiVideoUrl`).
  - **ElevenLabs (`eleven_v4`)** for studio voiceovers (`voiceAudioUrl`) with millisecond word-level caption alignment (`beat.captionWords`).

### 4. Video, Carousel & Photo Studio + Server-Side FFmpeg HD MP4 Renderer
- **4 Live-Switchable Formats**: `POV Aesthetic`, `Beat-Drop Edit`, `Split VS Hook`, and `Trailer Cinema`.
- **Real Server-Side 1080×1920 H.264 `.mp4` Assembly**: Bundled `ffmpeg-static` composites Flow Veo clips or multi-scene Pinterest Ken Burns motion + burned-in word-synced karaoke ASS captions + ElevenLabs voiceover (or synthesized 120 BPM groove) into an Instagram/YouTube-ready `.mp4`, served with full HTTP `206 Partial Content` range streaming (`/api/generated/[...segments]`).
- **5-Slide Interactive Carousels**: Scrub slides `01–05`, preview Live Feed vs Studio mode, and download individual slides or **All 5 PNGs** in one click.
- **Client-Side Logo Cleanup**: Automatically removes flat white backgrounds from uploaded business logos on Canvas.

### 5. Review Gate, 10-Step Undo, Background Auto-Poster & 6-Channel Publishers
- **Inline Hook & CTA Editing** + **3-Second Remake** with persistent Brand DNA feedback memory + **10-Step Undo (`v1..v10`)**.
- **Real Background Scheduled Auto-Poster**: Pick any custom date & time (or test with **`In 1 min`** / **`Fire Scheduled Now`**); the server worker polls due scheduled items every 20 seconds across all workspaces and dispatches them automatically.
- **Live Publishers Wired for All 6 Platforms**:
  - **Instagram** (Meta Graph API `/media` + `/media_publish` with `alt_text`)
  - **Facebook** (Meta Graph API Page feed)
  - **Pinterest** (API v5 `/v5/pins`)
  - **YouTube Shorts** (YouTube Data API v3 Resumable `.mp4` Upload)
  - **LinkedIn** (REST Posts API)
  - **X** (API v2 `/2/tweets`)
  - Plus universal **n8n / Zapier / Make Webhook** dispatch.
  - *Channels without live tokens run safely in Studio Auto mode so you can test the entire workflow end-to-end before going live.*

### 6. Multi-User Auth, Isolated Client Workspaces & Cloud Postgres / Supabase
- **Salted `scrypt` Authentication** with HMAC-SHA256 signed HttpOnly session cookies (`cf_session`, `cf_workspace`).
- **Multi-Brand Agency Workspaces**: Create and switch between isolated client workspaces — each with its own Brand DNA, Trends, 31-day calendar, AES-256-GCM encrypted API Vault, and scheduled queue.
- **Dual-Mode Database**: Runs zero-config locally (`data/workspaces/*.json`) and switches automatically to **Supabase / PostgreSQL** when `DATABASE_URL` is set (`supabase/schema.sql` included).

---

## Quick Start

### Prerequisites
- **Node.js 20+** and **npm**

### 1. Install & Configure
```bash
cp .env.example .env.local
npm install
```

*(Optional)* Edit `.env.local` to add your `DATABASE_URL` (Supabase/Postgres), `AUTH_SECRET`, and AI/social keys — or configure all AI and social API keys directly inside the app under **Share → Vault**.

### 2. Run Locally (Development)
```bash
npm run dev
```
Open **http://localhost:3000**.

### 3. Production Build & Start
```bash
npm run build
npm run start
```
- App: **http://localhost:3000**
- Health check: **http://localhost:3000/api/health**

---

## Supabase / PostgreSQL Cloud Setup (Optional)

1. Create a PostgreSQL database (e.g., on Supabase).
2. Set `DATABASE_URL` in `.env.local`:
   ```env
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@db.YOUR_PROJECT.supabase.co:5432/postgres
   ```
3. Tables (`cf_users`, `cf_workspaces`, `cf_workspace_state`) are created automatically on first request, or you can run [`supabase/schema.sql`](./supabase/schema.sql) manually in the Supabase SQL Editor.

---

## API Reference

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | `GET` | Service readiness, DB mode, FFmpeg status, configured providers |
| `/api/state` | `GET` | Hydrate active workspace state, trends, 31-day calendar, vault status, auth |
| `/api/intelligence/autopilot` | `POST` | Synthesize Brand DNA from any business prompt + live trends + 31 unique posts |
| `/api/trends` | `POST` | Rescan live News, Reddit, and Google Trends signals |
| `/api/business` | `POST` | Update Brand DNA profile, colors, logo, and posting settings |
| `/api/assets/[id]/review` | `POST` | `approve`, `remake`, `undo`, `schedule`, `share_now`, `update_copy`, `delete` |
| `/api/assets/[id]/move` | `POST` | Persist drag-and-drop calendar slot move or swap |
| `/api/assets/[id]/render-mp4` | `POST` | Server-side FFmpeg 1080×1920 H.264 `.mp4` render with burned captions & audio |
| `/api/assets/approve-all` | `POST` | Batch approve & auto-share all pending items |
| `/api/ai-engine` | `GET`, `POST` | Check AI capabilities, `ping_flow`, `audit_asset`, `generate_media` (`image`/`video`/`voice`) |
| `/api/scheduler` | `GET`, `POST` | Inspect or trigger due scheduled auto-posts |
| `/api/connections` | `POST` | Toggle social channels and save AES-256-GCM encrypted Vault keys |
| `/api/generated/[...segments]` | `GET` | HTTP `206` Range streaming for runtime-generated `.mp4`, `.mp3`, and images |
| `/api/media/proxy` | `GET` | SSRF-guarded same-origin image proxy for Canvas rendering & export |
| `/api/auth/register` | `POST` | Register new user (`scrypt` hash) + isolated personal workspace |
| `/api/auth/login` | `POST` | Sign in and issue signed HttpOnly session cookie |
| `/api/auth/logout` | `POST` | Clear session cookie |
| `/api/auth/me` | `GET` | Return active authenticated user, workspaces, and DB mode |
| `/api/workspaces` | `GET`, `POST` | List, create, or switch isolated brand workspaces |

---

## Project Structure

```text
src/
├── app/
│   ├── api/                 # 19 App Router API endpoints (auth, workspaces, scheduler, FFmpeg MP4, AI engine, publishers)
│   ├── layout.tsx           # Self-hosted Figtree, Bricolage Grotesque & Playfair Display fonts
│   └── page.tsx             # Entry page rendering ContentOsMachine
├── components/
│   ├── ContentOsMachine.tsx # Main 3D Content Globe + Split Drag-and-Drop Calendar Workspace
│   ├── ContentGlobe3D.tsx   # 60fps 3D Content Globe & editorial mini post tiles
│   ├── MediaStudioCanvas.tsx# 9:16 Video & 4:5 Carousel Canvas, HD MP4 / Flow Veo / Voice playback & export
│   ├── ReviewGateView.tsx   # Studio inspector, inline Hook/CTA edit, Remake/Undo, Schedule picker, Editorial score
│   ├── ConnectionsVaultView.tsx # 6-channel connectors + AES-256-GCM encrypted AI & Social Vault
│   ├── AccountWorkspacesView.tsx # Sign Up/In, multi-brand workspaces & production readiness checklist
│   ├── BusinessDnaView.tsx  # Brand DNA & preset editor
│   └── TrendRadarView.tsx   # Live trend radar & campaign launcher
├── lib/
│   ├── auth.ts              # scrypt hashing & HMAC-SHA256 signed HttpOnly cookies
│   ├── db.ts                # Dual-mode Postgres/Supabase + local multi-tenant DB adapter
│   ├── store.ts             # AsyncLocalStorage workspace-scoped state & encrypted vault
│   ├── scheduler.ts         # Multi-workspace background auto-poster worker
│   ├── video-assembler.ts   # Server-side FFmpeg 1080×1920 H.264 MP4 encoder + ASS karaoke captions
│   ├── publishers.ts        # Live publishers for Instagram, Facebook, Pinterest, YouTube Shorts, LinkedIn, X & Webhook
│   ├── creative-engine.ts   # Storyboard, captions, alt-text & editorial quality scoring
│   ├── month-builder.ts     # Zero-duplicate 31-day calendar builder with pop-culture moment crossovers
│   ├── intelligence.ts      # Live News/Reddit/Trends ingestion & business synthesizer
│   ├── pinterest.ts         # Multi-source vertical visual curation pool
│   └── social-growth/       # Google Flow (Veo), OpenAI/Gateway AI, ElevenLabs TTS & Editorial Copy Editor
└── playbooks/               # 5 editorial & production playbooks (brand_profile, editor, month_plan, post, reel)
supabase/
└── schema.sql               # Postgres / Supabase DDL schema
```

---

## Security Notes
- Never commit `.env.local` or `data/` (contains local workspace JSONs, encrypted vault blobs, and local `.auth-secret`).
- Set strong random values for `TOKEN_SECRET` and `AUTH_SECRET` before deploying publicly, and set `COOKIE_SECURE=true` behind HTTPS.
