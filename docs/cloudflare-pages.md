# Cloudflare Pages: connect, preview, roll back

`docs/DEPLOYMENT.md` is the authoritative, command-by-command deployment procedure. This
page covers the Pages-specific parts: the GitHub integration, preview deployments, custom
domains and rollback.

## Project settings

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/` (repository root) |
| Production branch | `main` |
| Node version | 22 (`NODE_VERSION=22` as a build variable if the default differs) |

`npm run build` runs `npm run typecheck`, copies the legacy export tool and then runs
Vite. A type error fails the deployment, which is intended.

## Environment variables and secrets

| Name | Type | Required |
| --- | --- | --- |
| `NODE_VERSION` | build variable | no, default is fine |
| `AUTH_SESSION_PEPPER` | secret | recommended |
| `NVD_API_KEY` | secret | no |
| `GITHUB_TOKEN` | secret | no |
| `AUTH_LOGIN_LIMIT`, `AUTH_REGISTER_LIMIT` | plain variable | no |
| `MAX_BODY_BYTES` | plain variable | no |

Set secrets with `npx wrangler pages secret put <NAME> --project-name <project>` or in the
dashboard under **Settings → Variables and Secrets**. Never put a secret in a `VITE_*`
variable: Vite inlines those into the browser bundle.

## D1 binding

The binding name must be `DB`. `wrangler.jsonc` declares it, and Pages applies that file
for a direct upload. For a Git-connected project, add the same binding in the dashboard so
preview and production deployments both see it.

`database_id` in `wrangler.jsonc` ships as the all-zero placeholder so local commands work.
Replace it with the real id before a direct upload deploy.

## Preview deployments

Every pull request gets a preview URL when the project is connected to GitHub. Preview
deployments use the same D1 binding unless you configure a separate preview database — do
that if you do not want test traffic in production data.

To keep previews from touching production data:

1. Create a second D1 database, for example `wvlabos-preview`.
2. Apply the same migrations to it.
3. Point the preview environment's `DB` binding at it.

## Custom domain

1. Open the Pages project → **Custom domains**.
2. Add the domain or subdomain.
3. Follow the DNS instruction (CNAME to the Pages hostname, or the nameservers already on
   Cloudflare).
4. Wait for the certificate to be issued. Pages issues it automatically.

Do not change the existing live URL without recording the change in `CHANGELOG.md`.

## Rollback

- **Dashboard:** Deployments → pick an earlier successful deployment → **Rollback**.
- **CLI:** redeploy a known-good commit:
  ```bash
  git checkout <good-commit>
  npm ci && npm run build
  npx wrangler pages deploy dist --project-name <project>
  ```

Database migrations are not rolled back automatically. Every migration must be safe to
run against existing rows, and a destructive change needs a backup first:

```bash
npx wrangler d1 export wvlabos --remote --output backup.sql
```

## Cache behaviour

`public/_routes.json` limits Functions to `/api/*`. The catalogue response is cached; API
responses that contain user data are `no-store`. After a deployment, hard-reload once if
an old asset is cached.

## Known constraint

Cloudflare Pages cannot run cron triggers. The scheduled source sync therefore needs a
separate Worker. Until it exists, use the authenticated manual sync route.
