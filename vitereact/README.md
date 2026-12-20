# LaunchPulse Web App Template

This is the source of truth for generated `single-agent` web projects. Build the actual product experience first, with a visible UI that feels intentionally designed.

## Project Structure

- `src/` contains the React app.
- `src/index.css` defines semantic design tokens and global styling.
- `src/components/` contains shared UI components.
- `src/hooks/` contains reusable hooks.
- `src/lib/` contains utilities and client helpers.
- Backend code, when needed, lives in `/app/backend`.

## Design Quality Bar

Before major UI work, write or update `/app/.launchpulse/website-art-direction.md` with:

- product/category and target user
- visual tone and 2-3 best-in-class references
- typography pairing
- color palette
- layout stance
- one signature interaction
- first-screen promise

Do not ask the user to choose a direction. Pick a strong direction from the prompt and implement it.

## Avoid Generic AI Defaults

Do not ship:

- Inter/Poppins/Roboto-only typography without a stronger display/body pairing
- purple-to-blue gradients on white as the default identity
- centered SaaS hero + pill CTA + three feature cards with icons in colored circles
- decorative gradient blobs, glassy cards, or bokeh/orb backgrounds
- placeholder color blocks where product, place, work, or UI imagery is needed
- raw hex colors or arbitrary Tailwind color values scattered through components

## Token System

Use semantic tokens from `src/index.css`:

- `--background`
- `--foreground`
- `--surface`
- `--muted`
- `--muted-foreground`
- `--accent`
- `--accent-foreground`
- `--primary`
- `--primary-foreground`
- `--border`
- `--ring`
- `--shadow-elevated`
- `--font-display`
- `--font-body`

Tailwind maps these to classes such as `bg-background`, `text-foreground`, `bg-surface`, `text-muted-foreground`, `bg-accent`, `text-accent-foreground`, `border-border`, `font-display`, and `font-body`.

Components should reference meaning, not one-off colors. If the project needs a new palette, change the tokens first.

## Category-Aware Direction

- Studio or portfolio: editorial typography, real/generated project imagery, strong case-study cards, clear contact path.
- SaaS or tool: workflow clarity, dense but calm layouts, realistic data, excellent empty/loading/error states.
- Consumer or lifestyle: immersive first viewport, tangible product/place imagery, natural mobile rhythm.
- AI product: show the tool in the first screen with real UI, examples, or generated outputs instead of abstract decoration.
- Marketplace or content: prioritize browsing, comparison, trust, search/filtering, and repeat-use navigation.

## Motion

Use one signature motion idea, not scattered animation. CSS transitions are enough for most projects. If adding a motion library, install it first and keep `prefers-reduced-motion` respected.

## Verification

Before finishing:

- Check desktop and mobile layouts.
- Confirm text does not overlap or overflow controls.
- Confirm the page does not look like a default scaffold.
- Confirm loading, empty, error, and success states match the same visual system.
- If backend routes changed, verify the real endpoint contract with `curl`.
