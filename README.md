# CampusGigs — A Peer-to-Peer Micro-Task Marketplace for Student Communities 

**CampusGigs** is a web-based platform that connects students who need help with small tasks to other students willing to complete them for payment. It allows users to post tasks, browse available opportunities, apply or bid for tasks and manage their work efficiently. The platform supports task categories such as poster designing, proofreading, tutoring, data entry and event assistance. It provides user authentication, task management, application tracking, payment simulation and review features. The system includes a responsive user interface and database integration to ensure secure data storage and smooth task management. It aims to encourage student collaboration, skill sharing and earning opportunities within campus communities.

## Project Structure

```text
CampusGigs/
├── database/
│   ├── schema.sql          # MySQL 8.0 schema (5 core tables, FKs, CHECKs, indexes)
│   ├── seed.sql            # Sample demo users, tasks, applications, payments, reviews
│   └── setup.js            # Automated schema + seed runner (npm run db:setup)
├── public/
│   └── index.html          # Existing CampusGigs UI wired to /api/*
├── src/
│   ├── config/db.js        # mysql2/promise connection pool
│   ├── middleware/auth.js  # JWT auth & role_enum helpers
│   ├── routes/
│   │   ├── auth.js         # Register, login, profile, role switching
│   │   ├── tasks.js        # List/filter, detail, create, cancel, complete, stats
│   │   ├── applications.js # Apply/bid, accept bid (transactional), my apps
│   │   ├── payments.js     # Escrow payments (mine & by task)
│   │   └── reviews.js      # Mutual reviews & user review history
│   └── server.js           # Express app + static UI server
├── .env.example            # Copy to .env and fill in your MySQL password
└── package.json
```

## Database Schema (Core Tables)

```mermaid
erDiagram
    users ||--o{ tasks : "posts (poster_id)"
    users ||--o{ applications : "submits (tasker_id)"
    users ||--o{ reviews : "writes (reviewer_id)"
    users ||--o{ reviews : "receives (reviewee_id)"
    tasks ||--o{ applications : "receives (task_id)"
    tasks ||--o| payments : "has escrow (task_id)"
    tasks ||--o{ reviews : "generates (task_id)"

    users {
        INT id PK
        VARCHAR name
        VARCHAR email UK
        VARCHAR password_hash
        ENUM role_enum "poster|tasker|both"
        TINYINT is_admin
    }
    tasks {
        INT id PK
        INT poster_id FK
        VARCHAR title
        TEXT description
        ENUM category
        DECIMAL budget
        DATE deadline
        ENUM status "open|assigned|completed|cancelled"
    }
    applications {
        INT id PK
        INT task_id FK
        INT tasker_id FK
        DECIMAL bid_amount
        TEXT message
        ENUM status "pending|accepted|rejected"
    }
    payments {
        INT id PK
        INT task_id FK
        DECIMAL amount
        ENUM status "pending|released"
        TIMESTAMP timestamp
    }
    reviews {
        INT id PK
        INT task_id FK
        INT reviewer_id FK
        INT reviewee_id FK
        TINYINT rating "1..5"
        TEXT comment
    }
```

## Setup & Run

1. **Configure `.env`**
   ```powershell
   cd C:\Users\hp\.gemini\antigravity\scratch\CampusGigs
   Copy-Item .env.example .env
   ```
   Open `.env` and set `DB_PASSWORD` to your local MySQL 8.0 `root` password (and set a strong `JWT_SECRET`).

2. **Create tables & load seed data** (choose either option):
   - **Option A — Automated (recommended):**
     ```powershell
     npm run db:setup
     ```
   - **Option B — MySQL Workbench:**
     Open and execute `database/schema.sql`, then `database/seed.sql`.

3. **Start the server**
   ```powershell
   npm start
   ```
   Open **http://localhost:3000** in your browser.
   Health check: **http://localhost:3000/api/health**

## Demo Login Accounts

All seeded accounts use password: **`password123`**

| Email | `role_enum` | Notes |
| --- | --- | --- |
| `rahul@campus.edu` | `both` | Can post tasks and bid |
| `meera@campus.edu` | `poster` | Poster-only account |
| `sana@campus.edu` | `tasker` | Tasker-only account |
| `admin@campus.edu` | `both` | `is_admin = 1` (sees admin tab) |

## REST API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Verifies MySQL connectivity |
| `POST` | `/api/auth/register` | Create user (`bcrypt` hashed password) |
| `POST` | `/api/auth/login` | Authenticate & return JWT |
| `GET` | `/api/auth/me` | Current user profile + rating stats |
| `PATCH` | `/api/auth/role` | Switch `role_enum` (`poster`/`tasker`/`both`) |
| `GET` | `/api/stats` | Marketplace counters for Home |
| `GET` | `/api/tasks` | Browse/filter tasks (`q`, `category`, `status`, `minBudget`, `maxBudget`, `sort`, `mine=1`) |
| `GET` | `/api/tasks/:id` | Single task with applicants, payment, reviews |
| `POST` | `/api/tasks` | Create a new task (`poster` or `both`) |
| `PATCH` | `/api/tasks/:id/cancel` | Cancel an open task & reject pending bids |
| `PATCH` | `/api/tasks/:id/complete` | Transactionally complete task & release payment |
| `GET` | `/api/applications/mine` | Logged-in user's submitted bids |
| `POST` | `/api/tasks/:id/applications` | Submit a bid (`tasker` or `both`) |
| `POST` | `/api/tasks/:id/applications/:appId/accept` | Transactionally accept bid, reject others, assign task, insert `pending` payment |
| `GET` | `/api/payments/mine` | Escrow payment history (incoming/outgoing) |
| `GET` | `/api/payments/task/:taskId` | Payment record for a specific task |
| `POST` | `/api/tasks/:id/reviews` | Submit/update mutual review on completed task |
| `GET` | `/api/users/:id/reviews` | Public reviews received by a user |
