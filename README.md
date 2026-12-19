# LeadPulse B2B — Intent Lead Scraper & Smart Daily Credit Manager

A lightweight, production-ready B2B intent lead discovery platform with a FastAPI + SQLite backend, React + Tailwind CSS frontend, multi-platform Serper.dev search, and Gemini (`gemini-2.5-flash`) buyer-intent verification.

## Features

- **Website Panel (`/`)**:
  - Dynamic active skill buttons with live `(remaining / allocated)` credit counters.
  - Silent 3-stage pipeline: **Strict Quota Gate -> Serper.dev Multi-Platform Search -> Gemini 2.5 Flash Verification**.
  - Filters for Platform (`All`, `LinkedIn`, `Facebook`, `Upwork`), Date (`24h`, `7d`, `30d`, `All`), Minimum Match Score (`70%+`, `80%+`, `90%+`), Skill, and Keyword search.
  - Only genuine client leads scoring `>= 70%` are stored and displayed; job boards, courses, and self-promotion are silently discarded.
- **Admin Dashboard (`/admin`)**:
  - Live `SERPER_API_KEY` and `GEMINI_API_KEY` rotation stored in SQLite (with `.env` fallback).
  - Editable Daily Credit Goal (default `83`, seeded as `21 / 21 / 21 / 20` across 4 default skills).
  - Automatic credit rebalancing across unlocked active skills when any skill is locked, added, toggled, or deleted, plus **Reset Locks & Auto-Balance**.
  - Automatic midnight reset of `used_today` counters on the first API call of a new day.
  - Searchable & deletable Verified Leads log.

---

## Quick Start

### 1. Environment Configuration

Copy `.env.example` to `.env` in the project root (`c:\Lead_Scrapper_tool\.env`):

```bash
cp .env.example .env
```

Optionally populate `SERPER_API_KEY` and `GEMINI_API_KEY` in `.env` (or configure/override them anytime in `/admin`).

### 2. Run the FastAPI Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend API will run at `http://127.0.0.1:8000` (Swagger docs at `http://127.0.0.1:8000/docs`).

### 3. Run the React Frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Frontend will run at `http://localhost:5173` and proxy `/api/*` requests to `http://127.0.0.1:8000`.

### 4. Run Automated Verification Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
