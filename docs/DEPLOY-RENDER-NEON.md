# Deploy SafeTrip Planner for free (Render + Neon)

This repository uses a free Render Static Site for the Vite frontend, a free Render Web Service for the Express API, and Neon Free for PostgreSQL.

## 1. Create the Neon database

1. Create a project at https://console.neon.tech/.
2. Choose a region close to the Render API (Singapore is configured in `render.yaml`).
3. Create/open the default database and copy its **pooled** connection string.
4. Keep the connection string private. It must include TLS (Neon's generated URL normally includes `sslmode=require`).

Neon Free currently includes 100 compute-hours and 1 GB of Postgres storage per project. Compute scales to zero after five minutes of inactivity, so the first database request after idle may be slower. Check current quotas in Neon's dashboard.

## 2. Create the Render Blueprint

1. Push this branch or merge its deployment configuration into the branch you want to deploy.
2. Open https://dashboard.render.com/blueprints and choose **New Blueprint Instance**.
3. Connect `SaiKiran0078/SafeTrip-Planner` and select the branch containing `render.yaml`.
4. Render should detect two services:
   - `safetrip-planner-sai-kiran` — free static frontend.
   - `safetrip-planner-sai-kiran-api` — free Docker web service.
5. When prompted for `DATABASE_URL`, paste the Neon pooled connection string. Do not put it in Git or in this file.
6. Review the plan for the API and confirm it is **Free** before applying the Blueprint.

The Blueprint generates `JWT_SECRET` for the API. Do not replace it with a public or checked-in value.

## 3. Verify the deployment

- Open the frontend URL: https://safetrip-planner-sai-kiran.onrender.com
- Check API readiness: https://safetrip-planner-sai-kiran-api.onrender.com/ready
- Register a test account, sign in, create a trip, refresh, and confirm it remains in the database.
- Test direct refreshes on routes such as `/trips` and `/settings`.
- Check the Render API logs if the service does not become healthy. Database migrations run automatically at API startup.

## Free-tier behavior and known limitations

- Render Free web services spin down after 15 minutes without inbound traffic. The next API request can take about a minute to wake the service.
- Neon Free compute suspends after five minutes idle; the next database operation can take a little longer.
- Render Free web services have an ephemeral filesystem. SafeTrip's uploaded trip documents are written to `/tmp/safetrip-uploads` and **are not durable**: they can disappear after a restart, redeploy, or spin-down. Do not use document uploads as long-term storage on this free setup.
- Keep the Neon connection string and generated JWT secret in Render environment variables only.
- Free tiers have quotas and can change. This setup is intended for a portfolio/demo deployment, not production or sensitive travel documents.

## If you change the Render service names

The frontend's `VITE_API_URL`, the API's `CORS_ORIGIN`, and the frontend Content-Security-Policy `connect-src` entry in `render.yaml` must all use the new API/frontend hostnames. Update them together before syncing the Blueprint.
