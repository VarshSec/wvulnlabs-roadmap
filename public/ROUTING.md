# Static output routing

## `_routes.json` (strict JSON — no comments are allowed)

```json
{
  "version": 1,
  "include": ["/api/*"],
  "exclude": []
}
```

Only `/api/*` is handled by a Pages Function. Every other request is served
from the static assets.

## SPA fallback

There is deliberately **no `_redirects` file**.

Cloudflare Pages serves `index.html` for any path that does not match a static
asset, as long as the build output contains no `404.html`. That is the built-in
single-page-application behaviour, and it is what makes a hard refresh on
`/mastery` or `/lab/sqli-2` work.

A `_redirects` file with `/* /index.html 200` is the commonly published
alternative, but Wrangler rejects it as an infinite loop
(`Infinite loop detected in this rule and has been ignored`), so this project
uses the built-in behaviour instead and keeps the output free of a `404.html`.

## Why both matter

Together they guarantee the failure mode the brief calls out cannot happen: an
API request is never rewritten to the HTML page. `/api/v1/labs` always returns
JSON; `/mastery` always returns the SPA.

`docs/DEPLOYMENT.md` §5.3 has the `curl` commands that verify both behaviours
against a deployed URL.
