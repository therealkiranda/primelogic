# Changelog

## 1.0.1 — 2026-12-21

- Fixed bearer-token authentication by removing unnecessary stateful API / cookie CSRF middleware from the API stack.
- Removed unnecessary credentialed cookie mode from the frontend API client; Sanctum personal access tokens remain the API authentication mechanism.
- Added independent, touch-friendly mobile admin navigation scrolling and body scroll locking while the drawer is open.
- Added dedicated Settings routes for General, Commerce, Licensing, Email, Integrations, Access Policies and System Updates.
- Replaced settings placeholder alerts with an API-backed settings editor using the existing Laravel admin settings endpoints.
- Made the health endpoint report the actual VERSION file value.
- Added a HostPanel-aware fresh-install script that does not replace HostPanel-managed Nginx or SSL configuration.
- Updated the installed secure updater helper after a successful signed release update.
