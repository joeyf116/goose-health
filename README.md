# Goose Health

A private web app where our family keeps Goose's vet records, lab results and notes in one place, and uses Claude to dig into his labs alongside the published veterinary literature.

**Stack:** Vite + React + TypeScript, [Mantine](https://mantine.dev) components, Supabase (Auth, Postgres, Storage, Edge Functions), hosted on GitHub Pages.

## What it does

- **Documents**: upload PDFs, photos and reports into a private Supabase Storage bucket. Tag them by category and date, search them, and open them with short-lived signed links.
- **Lab results**: record values with the lab's reference ranges. Each test gets a trend chart, and out-of-range values are flagged.
- **Notes & journal**: shared daily observations, vet visit notes and questions, in Markdown.
- **Goose's profile**: breed, diagnoses, medications, diet and history. The AI reads this before every answer.
- **AI research**: ask questions in threaded conversations. Claude reads the profile, labs, recent notes and any documents you attach, searches veterinary journals and consensus guidelines, cites sources, and suggests questions for the vet.

## Privacy model

GitHub Pages is public, so the site holds no data. Everything lives in Supabase:

- Only emails in `public.family_members` can create an account. A trigger on `auth.users` rejects everyone else.
- Every table and the `goose-files` bucket use Row Level Security that checks `public.is_family()`.
- The browser only has the Supabase **publishable** key, which is safe to ship because RLS decides what it can do.
- The Anthropic API key lives only as a Supabase Edge Function secret.

## Setup

### 1. Supabase

1. Create a Supabase project.
2. Apply `supabase/migrations/20261202000000_init.sql` (SQL editor, or `supabase db push`).
3. Add the two of you to the allowlist:
   ```sql
   insert into public.family_members (email, display_name) values
     ('you@example.com', 'You'),
     ('spouse@example.com', 'Spouse');
   ```
4. Under **Authentication → URL Configuration**, set the Site URL to `https://<github-user>.github.io/goose-health/` and add `http://localhost:5173/goose-health/` to the redirect URLs for local dev.
5. Deploy the research function and set the key:
   ```sh
   supabase functions deploy research --no-verify-jwt
   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   ```

### 2. App config

Put the project URL and publishable key in `.env.production` (committed, used by the GitHub build) and `.env.local` (for local dev). See `.env.example`.

### 3. GitHub Pages

In the repo's **Settings → Pages**, set **Source** to **GitHub Actions**. Every push to `main` builds and deploys via `.github/workflows/deploy.yml`.

## Local development

```sh
npm install
npm run dev     # http://localhost:5173/goose-health/
npm run build
```

## Notes on the AI

- Model: Claude Opus 5.5 with adaptive thinking, web search and web fetch, with server-side refusal fallback turned on.
- The function returns right away and streams the answer into `ai_messages`; the page polls until it's done, so a long research answer survives a closed tab.
- Supabase Edge Functions stop after a wall-clock limit (150 s on the free plan, 400 s on paid). Very long research answers can be cut short on the free plan; the partial answer is kept.
- Attachments: PDFs, images and text files are sent to Claude directly (up to ~24 MB per question). Other file types are listed but not read.
