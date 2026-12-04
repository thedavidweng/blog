# David Blog

Bilingual (English/Chinese) Astro static blog deployed with Cloudflare Workers Static Assets.

- Package manager: **bun** (`bun install`, `bun run check`, `bun run build`).
- Run `mise run gate` before every push (`hk.pkl` enforces this on `pre-push`).
- Keep this single root `AGENTS.md`; never add `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.windsurfrules`, or `.clinerules`.
- Standards baseline: `thedavidweng/home` (`docs/standards.md`); domain terms in [GLOSSARY.md](GLOSSARY.md).
- Read relevant conventions before changing:
  - [Posts, frontmatter and comments](docs/agents/content.md).
  - [Image and OG asset rules](docs/agents/assets.md).
  - [Source comments and lint](docs/agents/code-style.md).
  - [Writing style](docs/writing-style-guide.md) for prose.
  - [Image workflow](docs/image-workflow.md) for image conversions.
