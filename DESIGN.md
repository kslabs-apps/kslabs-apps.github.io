# KS-Suite design rules (`DESIGN.md`)

One short page for every UI task (decision D54). Values are taken from the suite's own code: `specs/design-tokens.css` (the only theme file in this repository), `ks-utility/specs/plan-theme.md` (theme mode), `ks-utility/specs/hindi-style.md` and `ks-tv-launcher/specs/design-system.md` (TV). Where an app has its own palette (`plan-theme.md`: "each app owns its colours"), the app wins; this file never recolours a shipped app.

## 1. Order of authority
1. The owner's brief and `AGENTS.md`. 2. This file. 3. The app's own spec and theme code. 4. The skills in `skills/`: `frontend-design` (direction and craft), `ui-ux-pro-max` (offline accessibility and UX rules, palette table), `unslop` (pre-release pass). Skill text is advice and never overrides 1 to 3.

## 2. Offline, no tracking (suite rule, no exceptions)
- No CDN, no Google Fonts, no remote icons, images, scripts or analytics, in the app, the web view, the site or a preview. Fonts are the system stack or are bundled in the app; icons are bundled.
- Web font stack (from `specs/design-tokens.css`): `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", sans-serif`; mono: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`.
- No new npm, Cargo or Gradle dependency for design alone (minimalism ladder, `AGENTS.md` section 2).

## 3. Tokens (names and values of `specs/design-tokens.css`; one ramp, three text roles, one accent)
| Token | Light | Dark |
|---|---|---|
| bg | `#f4f7fb` | `#0b0f17` |
| surface (cards) | `#ffffff` | `#131a26` |
| surface-2 (raised, input, active row) | `#eef3f9` | `#1b2434` |
| text / subtle / muted | `#0f172a` / `#334155` / `#475569` | `#f1f5f9` / `#cbd5e1` / `#94a3b8` |
| hairline border | `rgb(15 23 42 / 0.08)` | `rgb(248 250 252 / 0.10)` |
| strong border | `rgb(15 23 42 / 0.18)` | `rgb(248 250 252 / 0.22)` |
| accent (links, focus, the one primary action) | `#0f766e` | `#2dd4bf` |
| on-accent | `#ffffff` | `#042f2e` |
| positive / warning | `#059669` / `#92400e` | `#34d399` / `#fbbf24` |

- **Hairline, surface, spacing:** depth is a surface step plus a 1 px hairline and soft Bento shadows (`0 4px 16px -2px rgb(15 23 42 / 0.06)` light, `0 4px 18px -2px rgb(0 0 0 / 0.35)` dark; stronger on hover).
- **Spacing, 4 px grid:** 4, 8, 12, 16, 24, 32, 48, 80 (`--space-1` to `--space-8`). Same thing, same size; space inside a group is smaller than between groups.
- **Shape:** 6 small, 8 controls, 12 cards (nested radius = outer minus padding, never below 4); pills only for chips.
- **Touch:** 44 px minimum target (48 dp on Android). Focus ring 2 px in the accent, always visible.
- **Motion:** `160ms cubic-bezier(0.22, 1, 0.36, 1)`, colour, background, border, opacity and transform only; off under `prefers-reduced-motion` / the OS animation setting.
- **Contrast floor:** text 4.5:1, large text and icons 3:1, in light and in dark, checked separately. Colour is never the only signal.

## 4. Light and dark (`plan-theme.md`)
- Three choices in every app: System default, Light, Dark, under Settings, Appearance, Theme; never a two-way toggle. The OS change applies live. Google TV apps may stay dark-only (their spec says).
- Web: write colours once as `light-dark(LIGHT, DARK)` with `color-scheme: light dark`; the theme switch sets `data-theme="light|dark"` on `<html>` (`applyTheme` of `ks-utility/theme`). Compose: a light and a dark `ColorScheme`. Tauri: also the window's `set_theme`.

## 5. English and Hindi (both, always)
- Every string is in `en.json` and `hi.json`; Hindi follows `hindi-style.md` (natural app Hindi, Latin digits, no Devanagari digits). Design for the longer language: no fixed-width labels, no one-line truncation of a key action, wrap or grow.
- Type: body 16 px / line height 1.55 (suite value); the 1.1 "tight" value is for Latin display text only. Rule for Devanagari: headings, buttons and table rows never below 1.3, never a fixed row height for text, no negative letter spacing and no all-caps styling on Hindi (it has no case); keep the weight at 400 to 500 so conjuncts stay readable. Check long Hindi strings at the smallest size of each screen. (This line-height rule is new here; confirm it in the Karya Code Devanagari spike.)
- Scale: 12 meta, 14 secondary, 16 body, 18 lead, 20 large, 36 to 56 hero (`clamp(2.25rem, 3vw + 1.25rem, 3.5rem)` on the site), weights 400 and 500 only, tabular figures for numbers.

## 6. One toolkit per platform (each platform build is its own app)
| Surface | Use | How the tokens land |
|---|---|---|
| Tauri web views (Agni Forge `ks-forge`, Garuda Downloader `ks-download-manager`), the site, the Chrome extension pages | shadcn/ui token names and copy-paste primitives, written as plain CSS variables (`--background`, `--foreground`, `--card`, `--muted`, `--border`, `--ring`, `--radius`, mapped to section 3) | no Tailwind or React added for design; no CDN; a primitive is copied in and edited, not installed |
| Karya Code `ks-code` (pure Rust, `gpui`) | `gpui-component` (Apache-2.0, shadcn-inspired) | section 3 values as its theme; Devanagari shaping verified in the planned spike before v0.1 grows |
| Android, Google TV and Compose Desktop apps (8 Kotlin apps) | native Material 3 (`MaterialTheme`, `ColorScheme`, `Shapes`, `Typography`) | hairline 1 dp, surface steps, shapes 6/8/12 dp, spacing in dp from the grid; zero web or React look-alikes |
| macOS and Windows desktop | the same toolkit as above; native menu bar and title bar follow the theme mode | per-platform tuned, not a port of another platform |

## 7. Google TV (`ks-tv-launcher` design system is the reference)
- Canvas 960 x 540 dp scaled to the window; overscan-safe padding 48 dp left and right, 27 dp top and bottom. Same layout on 32 to 100 inch; text only gets physically bigger.
- Type floor 9 sp (caption), 12 sp for anything read at a glance (titles, clock, tile names); follow the system font scale up to 1.3.
- Focus is the interface: scale 1.06 with a 3 dp light border on the focused item, no focus trap, Back always leaves.
- Every TV UI change is tested on the emulators of 43, 50, 55, 65, 75, 85 and 100 inch (one at a time, `scripts/emulators.sh`).

## 8. How this overrides the defaults of the skills
| Skill default | In this suite |
|---|---|
| React, Tailwind, Next.js, shadcn install, Google Fonts or icon CDNs | Section 6 and 2: CSS variables or the native toolkit, bundled fonts and icons |
| Serif plus cream plus terracotta looks, "pick a bold new palette" | The tokens of section 3 for the site and new apps; shipped apps keep their palette |
| Ask the client and wait; take screenshots to review | Report open questions in the final report; read the accessibility tree or the UI dump, screenshots only for an explicit visual gate |
| Image generation | Only for ideas and large artwork, as a trial with the Kosh Explorer icon (owner, 2026-12-30). Final icons are drawn as shapes; no app creates or loads such pictures |
| Page snapshot tools, Python search scripts | Not shipped, never run |
| English-only copy rules | English and Hindi in the same change |

## 9. When to run what
- New screen or app: `frontend-design` (write the short direction and token plan, review it against the brief), then build with this file.
- Review or before delivery: `ui-ux-pro-max` priority table and `references/pro-rules.md` checklist.
- Before a release candidate, on its UI surfaces only: `unslop` (audit with `references/signs.md`, fix, report). Not on every small edit.
- Verify with the accessibility tree first (`AGENTS.md` section 2), PNG only on failure or a pixel gate.
- Accessibility snapshot of `site/`: `agent-browser` (pinned 0.45.1, local, headless, installed with `scripts/bootstrap.sh --install-agent-browser`): serve `site/` on `127.0.0.1`, `agent-browser --session <name> open <url>`, `snapshot`, `close`, stop the server. Use the installed Chrome (`AGENT_BROWSER_EXECUTABLE_PATH`), set `AGENT_BROWSER_NO_VERSION_CHECK=1`, never run `agent-browser install`.
