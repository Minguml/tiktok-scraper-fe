<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## UI rules (shadcn/ui first)

- Prefer shadcn/ui components by default. Whenever a suitable shadcn/ui component is available, use it instead of building a component from scratch.
- Customize when necessary: extend or customize an existing component when the design needs custom styling, behaviour, interactions or business logic.
- Don't reinvent buttons, dialogs, dropdowns, popovers, tooltips, inputs, tables or form controls when shadcn/ui has them.
- Follow the project's design tokens, CSS variables, Tailwind conventions and component patterns.
- Compose existing shadcn/ui components for complex UI instead of replacing their internals.
- Don't add another UI component library.

Decision order: 1) a fitting component already in `src/components/ui`? Reuse and customize it. 2) Otherwise add it with `npx shadcn@latest add <name>`. 3) Only if shadcn/ui can't reasonably do it, write a custom component in the same conventions.
