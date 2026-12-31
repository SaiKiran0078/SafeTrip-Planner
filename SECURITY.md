# Security Policy

## Supported versions

Security fixes are applied to the current default branch. Deployments should use the latest reviewed commit and supported Node.js LTS release.

## Reporting a vulnerability

Do not open a public issue containing exploit details, credentials, personal data or uploaded travel documents. Contact the repository maintainer privately with a concise description, impact, reproduction steps and any suggested mitigation. Remove secrets and personal data from logs before sharing them.

## Deployment checklist

- Use HTTPS and a strong, unique `JWT_SECRET` (32+ random characters).
- Keep `.env`, database backups and the upload volume private.
- Restrict `CORS_ORIGIN` to trusted frontend origins.
- Use a managed PostgreSQL service or encrypted persistent storage and maintain tested backups.
- Keep Node.js and dependencies patched; review dependency alerts.
- Apply least-privilege access to the host, database and upload directory.
