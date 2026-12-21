<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Hosted instance (this VM)

- Live at https://retry-receipt.158-180-57-167.sslip.io (`/` product page, `/lab` live lab).
- It runs from a separate clone, `/home/ubuntu/retry-receipt-prod` (origin is this repo), as the systemd user service `retry-receipt.service` on `127.0.0.1:8730`. Its settings are in `.env.production.local` in that clone, not in git. `NEXT_PUBLIC_*` values are fixed at build time.
- Redeploy after committing here, from the prod clone: `systemctl --user stop retry-receipt.service && git fetch origin && git merge --ff-only origin/main && npm run build && systemctl --user start retry-receipt.service`. Run `npm ci` first if dependencies changed. Expect about 20 seconds of downtime.
- A restart keeps the SQLite ledger (`data/bookings.db`) and clears the in-memory run limits.
- Caddy site file: `/etc/caddy/Caddyfile.d/retry-receipt.caddy`. Run `sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile` before `sudo systemctl reload caddy`. Every address in the global `default_bind` line must exist on the machine or the reload fails. Leave the other sites alone.
- Checks before a deploy: `npm test`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm run build`.
- The dev server on port 3000 is the user's. Never stop it, and never use broad kill commands.
