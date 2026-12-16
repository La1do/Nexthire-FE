# Nexthire FE

Modern frontend for **Nexthire** — a job-matching and recruitment platform connecting job seekers with employers.

Built with **React 19, TypeScript, Vite, Tailwind CSS, Ant Design, TanStack Query, Zustand, and i18n (vi/en/ja)**.

<p align="center">
  <a href="https://github.com/La1do/Nexthire-FE">View on GitHub</a> ·
  <a href="https://github.com/La1do/Nexthire-FE/issues">Report a bug</a> ·
  <a href="https://github.com/La1do/Nexthire-FE/pulls">Contribute</a>
</p>

---

## 🖼️ UI Showcase

| Screen | What it shows |
|--------|---------------|
| [Home page](#home-page) | Hero banner, featured jobs, top companies, CV builder banner, platform features, application tracker |
| [Job Search & Filtering](#job-search--filtering) | Full-text search, category/location/salary filters, paginated results, saved jobs |
| [Job Detail View](#job-detail-view) | Full job description, requirements, benefits, related jobs, apply/save actions |
| [CV Templates & Builder](#cv-templates--builder) | Template gallery + draggable canvas editor with properties/layers panels |
| [Application Tracking](#application-tracking) | Candidate dashboard with application stats, status filters, CV preview modal |
| [Recruiter Dashboard](#recruiter-dashboard) | Company workspace: job pipeline, application stats, performance & pipeline panels |
| [Mobile Responsive](#mobile-responsive) | Job search adapted to iPhone viewport |

### Home page

![Home page](./docs/screenshots/00-home.png)

The public landing surface: hero banner with live location options, featured job cards, top companies carousel, and a CV-builder call-to-action. Data flows through **TanStack Query** (`useHomeData`) with reveal-on-scroll animations (`framer-motion`).

### Job Search & Filtering

![Job Search & Filtering](./docs/screenshots/01-job-search.png)

Full-text search with category, location, salary, employment-type, and experience filters. Results are paginated and saved-job state is hydrated from localStorage. Filter changes update the URL query string so results are shareable and back-button friendly.

### Job Detail View

![Job Detail View](./docs/screenshots/02-job-detail.png)

Full job description, requirements, benefits, location/time card, trust banner, and related-jobs carousel. Fetched by ID via `jobService.getJobById`; unauthenticated visitors can browse, while logged-in users see personalized save/apply state.

### CV Templates & Builder

![CV Templates](./docs/screenshots/03-cv-templates.png)
![CV Builder](./docs/screenshots/04-cv-builder.png)

Template gallery with search and category chips, feeding into a **draggable canvas CV editor** (`html2canvas` + `jspdf` pipeline for PDF export). Left panel (insert/templates/mine), center canvas stage, right properties/layers panels — all driven by a **Zustand** canvas store with undo/redo, multi-page support, and per-element styling.

### Application Tracking

![Application Tracking](./docs/screenshots/05-application-tracker.png)

Candidate dashboard showing application stats, status filters (all/applied/saved), and a list of submitted applications with CV preview. Data comes from `applicationService.getMyApplications`; empty/error states are handled with retry actions.

### Recruiter Dashboard

![Recruiter Dashboard](./docs/screenshots/06-recruiter-dashboard.png)

Company workspace for recruiters: job pipeline, application counts, performance metrics, and task list. Protected by role-based route guards (`RECRUITER`) and company-scoped business gates.

### Mobile Responsive

![Mobile job search](./docs/screenshots/07-mobile-search.png)

The job-search page adapted to an iPhone viewport (390×844), demonstrating responsive breakpoints and collapsible sidebars.

---

## 🚀 Key Frontend Engineering Highlights

- **Modern stack:** React 19 + TypeScript + Vite + Tailwind CSS v4, with Ant Design UI primitives and `lucide-react` icons.
- **Server-state & caching:** TanStack Query (`@tanstack/react-query`) for job/CV/company data with loading, error, and empty states handled consistently.
- **Client state:** Zustand stores (canvas editor, saved jobs, recruiter job management) plus `useApi`/`useAsync` hooks for request lifecycle management.
- **Interactive canvas/PDF pipeline:** Draggable CV builder (`html2canvas`, `jspdf`, `pdfjs-dist`, `@dnd-kit`, `react-moveable`) with multi-page documents, properties/layers panels, and template presets.
- **Routing & guards:** `react-router-dom` with role-based `RouteGuard` (candidate/recruiter/admin) and recruiter company business gates.
- **Authentication:** Axios client with access/refresh-token interceptor, `localStorage`/`sessionStorage` persistence, and auth-context user hydration.
- **Internationalization:** `vi` / `en` / `ja` locales with persisted language preference and locale-aware date formatting.
- **Charts:** `recharts` for recruiter performance/pipeline dashboards.

---

## 📁 Tech Stack & Project Structure

**Tech stack**

| Layer | Technology |
|-------|------------|
| Framework | React 19, TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS v4, CSS modules per page/layout |
| UI components | Ant Design, lucide-react |
| Data fetching | TanStack Query v5 |
| State management | Zustand |
| Routing | react-router-dom |
| Forms | react-hook-form + zod |
| Charts | recharts |
| Canvas/PDF | html2canvas, jspdf, pdfjs-dist, @dnd-kit, react-moveable |
| i18n | Custom locale provider (vi/en/ja) |
| Linting | oxlint |

**Source structure**

```text
src/
  app/              App shell, query client, route registry, root error boundary
  layouts/          MainLayout, CandidateLayout, RecruiterLayout, AuthLayout, AdminLayout (+ per-layout CSS)
  pages/            One folder per route (SearchPage, JobDetailPage, CvBuilderPage, ProfilePage, …)
  pages/_components/ Components shared across pages (EmptyState, Loading, BrandMark, LanguageSwitch, …)
  context/          AuthProvider, ToastProvider, GlobalLoaderProvider (+ Zustand-ish hooks)
  hooks/            Shared hooks (useApi, useAuth, useAuthGuard, useSearchJobs, useCanvasStore, …)
  lib/              API client (axios with refresh-token interceptor), auth token storage
  services/         API service modules (job, application, company, cvTemplate, recruiter team RBAC, mock seed)
  styles/           Global reset, design tokens, base elements, Tailwind entry (index.css only)
  i18n/             Locale provider + translations for vi / en / ja
  types/            Shared TypeScript types (jobs, applications, companies, CV, auth)
  assets/           Icons (lucide + custom admin icons), images
```

CSS ownership: global tokens live in `src/styles/index.css`; layout/page/component styles live next to their owning file (e.g. `src/pages/SearchPage/search-page.css`).

---

## 🛠️ Local Development Setup

### Prerequisites

- Node.js (≥ 20 recommended)
- npm (or pnpm)

### Install

```bash
npm install
```

### Environment

Copy the example file and adjust as needed:

```bash
cp .env.example .env.development.local
```

`.env.example`:

```env
VITE_API_BASE_URL=http://localhost:3000/api/v1
VITE_GOOGLE_CLIENT_ID=

# Dev only — mock recruiter RBAC services are ON by default.
# Set VITE_USE_MOCK=false to call the real API in dev.
VITE_USE_MOCK=true
```

> **Do not commit** `.env.development.local` — it's gitignored. Never commit real API keys or credentials.

### Run the dev server

```bash
npm run dev
```

Open http://localhost:5173

### Other useful scripts

```bash
npm run build   # Type-check + production build
npm run lint    # oxlint
npm run preview # Preview the production build locally
```

### Mock recruiter accounts (dev only)

When `VITE_USE_MOCK=true`, the company RBAC services run against a seeded mock database stored in `localStorage`. Every mock account uses password `123456`:

| Email | Company | Role |
|-------|---------|------|
| owner.pro@mock.nexhire | Mock Pro Company | OWNER |
| manager.pro@mock.nexhire | Mock Pro Company | MANAGER |
| staff1.pro@mock.nexhire | Mock Pro Company | STAFF |
| owner.free@mock.nexhire | Mock Free Company | OWNER |

See `docs/mock-accounts.md` for the full list and seed details. Production builds always use the real API.

---

## 📄 License

Private repository — © Nexthire.

---

Remote repository: https://github.com/La1do/Nexthire-FE.git
