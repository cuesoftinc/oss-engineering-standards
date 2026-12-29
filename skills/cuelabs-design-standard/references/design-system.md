# Design-system standard

The code is the master: a product's tokens and component library in its
repository, described by its `design.md`. Figma is not used (28 December 2026):
nobody reads, writes or checks against a Figma file, even when a tool offers
to.

## Design documentation standard

Each repo's `design.md` defines: reference feel, color tokens (held in
`web/src/design/tokens.css` with **true Light/Dark modes**, beside the
foundations tokens: spacing, radii, durations, z-index), type scale,
layout, component inventory, a numbered microinteraction catalog (`MI-n`,
referenced from pages.md), accessibility/motion rules, and the **shared
foundations block**, spacing scale (4px grid: 4/8/12/16/24/32/48/64),
breakpoints (640/768/1024/1280/1536), motion durations (120/200/250/300ms) +
easings, z-index layers (0/10/20/30/40/50), **Lucide** icons, focus ring
(2px accent, offset 2, :focus-visible). The foundations rows are identical
across products — changing one is an ecosystem PR touching every product.

**Docs describe the current system**: design docs are a snapshot of what
is on `main` now, not a changelog; git history and PRs are the changelog.

### Component-library standard

How each product's component library is built, in code:

- **Token pairing** — every accent/brand fill token pairs with an
  `on-accent`/`on-brand` color token for the ink rendered on it. Raw hex is
  allowed **only** for documented exceptions: on-media camera UI, gradient
  stops, effect/shadow colors, and crit-fill labels pending an `on-crit`
  token.
- **Theme delivery** — dark mode ships as **true Light/Dark token modes**,
  never as a `theme` prop on components. Every component is checked in both
  modes.
- **Naming** — PascalCase components; lowercase props for the variant axes
  (`kind`, `size`, `state`, …); icons by their Lucide slug; brand marks keep
  their official colors. The ecosystem auth CTA component is
  **`GoogleAuthButton`** (Google-only sign-in).
- **Engineering practices** — every color comes from a token; figures that
  line up use tabular numerals (`tnum`); the MI/motion notes and
  **[Decided]** mappings that apply to a component are in `design.md`.
- **Content** — photography must be licensed, with its attribution kept in the
  repository and shown where the licence asks for it; screens assemble from
  library components **only**.
- **Copy hygiene** — screens and prototypes carry **product copy only**; spec
  annotations (MI references, requirement IDs, implementation notes) belong
  in the docs, never on the screen.
- **Design accuracy** — marketing/design surfaces carry **no fabricated
  third-party statistics** (GitHub stars, member/user/download counts), no
  invented pricing or plan claims (until pricing is decided the only
  permitted lines are "self-hosting is free forever" / "cloud pricing
  announced at GA"), no invented SLAs or research statistics, and no
  implied customer endorsements. Product claims are framed as
  capabilities ("estimates measurements from a photo"), with no accuracy
  figure, demo data is clearly synthetic, and license claims match the repo
  `LICENSE` (CueLABS™ products: MIT).
  GitHub badges render as glyph + "Star" with **no count**.
- **Screen states** — every data-driven screen ships its **default,
  empty and loading** states: empty uses the `EmptyState` component with real
  first-run copy (plus a demo-data toggle where the product specs one);
  loading uses `Skeleton` primitives.
- **Prototyping standard** — a new design is agreed as a **working prototype**
  in the browser, built from the library's components and tokens, before it is
  built in the product. Its core journeys can be walked from start to end:
  every core screen is reachable and none is a dead end besides the last one.
  Transitions use the motion tokens (150-200ms for nav/tab switches).
- **Design QA loop**, before design sign-off, run audit → fix → re-verify
  rounds to convergence with **independent auditors** (not the builders)
  across three lenses: **completeness** (docs contract + states +
  prototype graph), **content** (wording, geometry on the 4px scale,
  placement, and data coherence, one narrative across screens: dates,
  ledgers, registries, role perspectives), and **polish** (mode flips,
  contrast, stray objects, rhythm). Findings carry file or element identifiers + severities;
  fixes are verified per-item against the finding ledger in the next
  round.
