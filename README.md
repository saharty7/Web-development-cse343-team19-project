# Reddit Clone — CSE343 Team 19

A Reddit-inspired full-stack web application developed for the Web Development course, Fall 2026.

## Technology Stack

**Frontend:** React, Vite, Tailwind CSS, React Router, TanStack Query, Axios.

**Backend:** Node.js, Express, MongoDB, Mongoose, JWT, bcrypt, Zod.

**Testing and Tools:** Jest, Supertest, ESLint, Prettier, GitHub Actions.

## Getting Started

### Prerequisites

- Node.js 24 LTS recommended
- npm
- Git
- MongoDB Atlas connection for database features

### Clone the Repository

```bash
git clone https://github.com/saharty7/Web-development-cse343-team19-project.git
cd Web-development-cse343-team19-project
git checkout develop
```

### Backend Setup

```bash
cd server
npm ci
```

Create a `.env` file based on `.env.example` and configure the required environment variables.

```bash
npm run dev
```

### Frontend Setup

Open a separate terminal from the repository root.

```bash
cd client
npm ci
```

Create a `.env` file based on `.env.example`.

```bash
npm run dev
```

### Local URLs

- Frontend: http://localhost:5173
- Backend: http://localhost:5000
- API health check: http://localhost:5000/api/health

## Authentication and Profiles

See the [setup and integration notes](docs/auth-profile.md) and the
[OpenAPI reference](docs/auth-profile.openapi.yaml).

## Repository Structure

- `client/` — React frontend
- `server/` — Express backend
- `docs/` — Project documentation
- `.github/workflows/` — Continuous integration

## Team Responsibilities

| Member | Responsibilities |
|---|---|
| Member 1 | Authentication, profiles, GitHub management and backend deployment |
| Member 2 | Communities, memberships, moderation and frontend deployment |
| Member 3 | Comments and nested replies |
| Member 4 | Posts, feed, and the Post model |
| Member 5 | Voting and search |
| Member 6 | AI summarization, sorting, pagination and shared UI |

## Git Workflow

- `main`: Stable application.
- `develop`: Integration branch.
- `feature/*`: Individual feature development.

Create feature branches from `develop` and submit pull requests back to `develop`.

All pull requests should pass CI checks and receive at least one approval before merging.

Use conventional commit messages, such as:

- `feat: add user registration`
- `fix: correct vote calculation`
- `docs: update API documentation`

## Security

Never commit `.env` files, database credentials, JWT secrets or API keys.

Use `.env.example` as the environment configuration template.