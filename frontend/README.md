# Prime Logic Frontend v1.0.0

React 18 + TypeScript + Vite frontend. In the single-site deployment, Laravel serves the built files from `backend/public/` and handles `/api/*` requests on the same origin.

## Production build

```bash
npm install
npm run typecheck
npm run build
```

Set `VITE_API_BASE_URL=/api` before building. The deployment installer builds this project and syncs `dist/` to Laravel's `public/` directory.

## Routes

- Public website: `/`
- Customer authentication: `/login`, `/register`
- Customer portal: `/portal/*`
- Admin: `/admin/*`
- Backend API: `/api/*`

Authentication forms use the Laravel API. Portal and admin route layouts check `/api/auth/me`; admin APIs separately enforce administrator roles. Some catalogue, portal and admin data views are still preview/demo UI and are not yet fully API-backed. Payment processing and release downloads are not enabled.
