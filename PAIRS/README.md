# PAIRS — React frontend

A second, independent HTTP client for the PAIRS API (the Streamlit app in
`backend/benchmark_generator/application/web` is the other one — both talk to
the same FastAPI backend over REST, neither depends on the other).

## Run it

```bash
cp .env.example .env   # VITE_API_BASE_URL, default http://localhost:8000
npm install
npm run dev             # http://localhost:5173
```

The API must be running separately (`poetry run api` from `backend/`) and
must allow this origin — see `ALLOWED_ORIGINS` in
`backend/benchmark_generator/application/api/app.py` (defaults to
`http://localhost:5173`, matching Vite's default port).

## Structure

```
src/
├── api/           client.ts (fetch wrapper), types.ts (DTOs mirroring
│                  docs/openapi.json), queries.ts (React Query hooks)
├── state/         stages.ts (RunStage <-> route mapping), runStorage.ts
│                  (localStorage), useRunSession.ts, useJobRunner.ts
├── components/     PipelineRail, JobTray, StatusBadge, Toast
├── layout/        AppShell (rail + content + job tray)
└── pages/         SetupPage, RunLayout, SqlGenerationPage, SqlReviewPage,
                   QuestionsPage, ParaphrasePage — one per RunStage
```

## Commands

- `npm run dev` — dev server with HMR
- `npm run build` — typecheck (`tsc -b`) + production build
- `npm run lint` — oxlint
- `npm run preview` — serve the production build locally
