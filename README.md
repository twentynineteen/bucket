# Bucket

A desktop video-production workflow app built with Tauri 2 (Rust + React/TypeScript). Bucket handles footage ingest, project creation, and integration with Adobe Premiere, Trello and Sprout Video.

**Platform:** macOS (primary)  
**License:** UNLICENSED (proprietary)

The current version lives in `package.json`; released builds are on the
[Releases page](https://github.com/twentynineteen/bucket/releases).

## What Bucket Does

Bucket is a single desktop app that ties together the repetitive steps of a video-production pipeline:

- **BuildProject** -- Select footage files, assign camera numbers, and generate an organised folder structure with an Adobe Premiere project in one step. File operations run in the Rust backend with real-time progress tracking.
- **Baker** -- Scan a drive for project folders, validate their structure (Footage, Graphics, Renders, Projects, Scripts), and create or update `breadcrumbs.json` metadata files in batch.
- **Upload** -- Publish videos to Sprout Video, generate custom posterframes, and manage hosting metadata.
- **Trello** -- Link projects to Trello cards, sync breadcrumbs metadata, and self-assign to cards.
- **Premiere** -- Install and update Premiere Pro CEP extension plugins (BreadcrumbsPremiere, Boring) with one click.
- **AI Tools** -- AI-powered script formatting for autocue/teleprompter use, powered by local Ollama models via the Vercel AI SDK.
- **Motion** -- Fill in reusable motion graphics templates and export them for After Effects or DaVinci Resolve, or as video.
- **Kavanagh** -- Automated QC checks on rendered videos: watermark presence detection and closing sting validation, powered by ffmpeg.
- **Settings** -- Per-domain configuration tabs covering Trello boards, Ollama connection, and app preferences. Thirteen themes available (System, Light, Dark, Dracula, Tokyo Night, Catppuccin variants, Solarized Light, GitHub Light, Nord Light, One Light).

## Screenshots

A tour of the main workflows. Captured with sample data on the Dark theme; several panels populate once Sprout, Trello and QC reference folders are configured.

<table>
  <tr>
    <td width="50%" valign="top">
      <b>Build a project</b><br/>
      <sub>Name the project, set camera count, add footage, and generate the folder structure + Premiere project in one step.</sub><br/><br/>
      <img src="docs/images/build-project.png" alt="BuildProject: project configuration, footage selection with camera assignment, and one-step project creation" />
    </td>
    <td width="50%" valign="top">
      <b>Upload to Sprout</b><br/>
      <sub>Publish to Sprout Video with the title naming guide (format templates, live advisory, colon check) and folder picker.</sub><br/><br/>
      <img src="docs/images/upload-sprout.png" alt="Upload to SproutVideo: video title with the naming guide showing the format template and an advisory hint, plus the Sprout folder picker" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Baker</b><br/>
      <sub>Scan a drive for project folders, validate their structure, and create or update breadcrumbs metadata in batch.</sub><br/><br/>
      <img src="docs/images/baker.png" alt="Baker: choose a folder and start a scan to find BuildProject folders and manage their breadcrumbs" />
    </td>
    <td width="50%" valign="top">
      <b>Posterframe</b><br/>
      <sub>Compose branded video thumbnails over a background with a live preview, then export or push to a Sprout video.</sub><br/><br/>
      <img src="docs/images/posterframe.png" alt="Posterframe: background selection, video title, export settings and a live thumbnail preview with zoom and pan" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Kavanagh QC</b><br/>
      <sub>Automated render checks: watermark presence throughout and a valid closing dip-to-white sting, via ffmpeg.</sub><br/><br/>
      <img src="docs/images/kavanagh.png" alt="Kavanagh: prerequisites for watermark and sting reference folders, and a control to choose a render and run quality control" />
    </td>
    <td width="50%" valign="top">
      <b>Premiere plugins</b><br/>
      <sub>Install and update Premiere Pro CEP extensions and open the extensions folder, without leaving the app.</sub><br/><br/>
      <img src="docs/images/premiere.png" alt="Premiere Plugin Manager: available plugins to install with one click and settings for the CEP extensions folder" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Settings &amp; themes</b><br/>
      <sub>Per-domain settings (Ollama, Trello, QC) and a live theme picker across thirteen themes.</sub><br/><br/>
      <img src="docs/images/settings.png" alt="Settings: AI model connection and an appearance section with a theme picker" />
    </td>
    <td width="50%" valign="top">
      <b>Trello</b><br/>
      <sub>Search and select Trello cards to append breadcrumbs and video information to a project.</sub><br/><br/>
      <img src="docs/images/trello.png" alt="Trello: search cards by name or description and select a card to update" />
    </td>
  </tr>
</table>

## Getting Bucket

Releases are published to GitHub via the `publish` workflow. The latest macOS build is available on the [Releases page](https://github.com/twentynineteen/bucket/releases). The app includes a built-in auto-updater.

## Development

### Prerequisites

- [Bun](https://bun.sh) -- package manager and script runner (replaces npm entirely)
- [Rust toolchain](https://rustup.rs) -- required by the Tauri 2 backend
- Xcode Command Line Tools (macOS) -- needed for native compilation
- [Ollama](https://ollama.com) with `ollama pull nomic-embed-text` -- needed to run
  `build:tauri`, and for the AI Tools features at runtime. See Building for how to
  skip it.

### Setup

```bash
git clone https://github.com/twentynineteen/bucket.git
cd bucket
bun install
```

### Running

```bash
bun run dev:tauri       # Start the full Tauri app in dev mode (primary dev command)
bun run dev             # Start the Vite frontend dev server only
bun run preview         # Preview the production frontend build
```

### Building

```bash
bun run build:tauri     # Build the complete desktop app
bun run build           # Build the frontend only
```

`build:tauri` writes its DMG to `src-tauri/target/release/bundle/dmg/`.

It also runs `prebuild:tauri` first, which regenerates the script-example
embeddings and needs Ollama running with `nomic-embed-text`. Without it the
build stops before Tauri starts. `examples.db` is committed, so if you are not
changing the examples you can skip that step:

```bash
CI=1 bun run build:tauri
```

### Tests

```bash
bun run test            # Run Vitest in watch mode
bun run test:run        # Run Vitest once (CI mode)
bun run test:coverage   # Run with coverage report
bun run test:ui         # Open the Vitest browser UI
```

End-to-end tests use Playwright:

```bash
bun run test:e2e                    # Run all e2e tests
bun run test:e2e:headed             # Run with a visible browser
bun run test:e2e:buildproject       # Run only BuildProject e2e tests
bun run test:e2e:report             # View the HTML test report
```

### Code Quality

Run these before committing:

```bash
bun run eslint:fix      # Fix lint issues (includes module-boundary rules)
bun run prettier:fix    # Auto-format (90 char width, single quotes, no semicolons)
bun run typecheck       # tsc --noEmit. CI fails without this; nothing else type-checks
bun run knip            # Detect unused exports and dependencies
```

Vite transpiles without type-checking, so neither a build nor the test run will
catch a type error. `typecheck` is the only thing that does, which is why CI
gates on it (#178).

## CI

Six GitHub Actions workflows cover tests, releases and dependency bumps:

| Workflow                                                        | Trigger                                                         | What it does                                               |
| --------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------- |
| **CI** (`ci.yml`)                                               | Push/PR to `master`, `release`                                  | Lint, typecheck, unit + Rust tests, E2E tests, macOS build |
| **E2E Slow Suite** (`e2e-tests.yml`)                            | Push to `master`, `release` touching `src/**` or `tests/e2e/**` | The `@slow` E2E specs (large transfer simulations)         |
| **Auto Release PR** (`auto-release-pr.yml`)                     | Push to `master` touching `package.json`                        | Detects a version bump, runs tests, opens the release PR   |
| **Publish** (`publish.yml`)                                     | Push to `release`                                               | Build app, create GitHub release, upload artifacts         |
| **Update NodeJS Dependencies** (`update-node-dependencies.yml`) | Push to `renovate/**` touching `package.json`                   | Build check for dependency bumps                           |
| **Update Rust Packages** (`update-rust-packages.yml`)           | Push to `renovate/**` touching `Cargo.toml`                     | Rust test run for crate bumps                              |

## Tech Stack

| Layer          | Technology                              |
| -------------- | --------------------------------------- |
| Frontend       | React 19 + TypeScript 6 + Vite 8        |
| Backend        | Tauri 2 (Rust 2021 edition)             |
| UI             | TailwindCSS 4 + Radix UI + Lucide icons |
| State          | Zustand + TanStack React Query          |
| State machines | XState (BuildProject workflow)          |
| Testing        | Vitest + Testing Library + Playwright   |
| AI             | Vercel AI SDK + Ollama (local LLM)      |
| Formatting     | Prettier + ESLint (auto-configured)     |

## Project Structure

```
src/
  features/
    AITools/        Script formatting + embeddings
    Baker/          Drive scanning, batch breadcrumbs updates
    Breadcrumbs/    Reads and writes each project's breadcrumbs.json
    BuildProject/   File ingest, camera assignment, project creation
    Kavanagh/       Render QC (watermark + closing sting)
    Motion/         Reusable motion graphics templates
    Premiere/       Premiere Pro plugin management
    Settings/       App configuration
    Trello/         Trello card management, video links
    Upload/         Sprout Video, posterframe generation
  shared/
    constants/      Timing, animation, project constants
    hooks/          Cross-feature hooks
    lib/            React Query infrastructure
    services/       Progress tracking, feedback, caching
    store/          Zustand stores (appStore, breadcrumbStore)
    types/          Shared domain types
    ui/             Radix primitives, sidebar, theme, layout
    utils/          Logger, storage, validation utilities

src-tauri/
  src/              Rust backend (file operations, API integrations)
  Cargo.toml        Rust dependencies
  tauri.conf.json   Tauri app configuration
```

Each feature module follows a strict convention: an `api.ts` I/O boundary wrapping all Tauri calls, a barrel `index.ts` with JSDoc exports, and `__contracts__/` tests enforcing shape, behaviour, and no-bypass rules. Shared modules never import from features.

## Further Reading

Start here:

- **[CLAUDE.md](./CLAUDE.md)** -- Module rules and pointers for agents and developers
- **[CODING_STANDARDS.md](./CODING_STANDARDS.md)** -- Testing policy and review rules
- **[docs/ONBOARDING.md](./docs/ONBOARDING.md)** -- Developer onboarding, from clone to first PR
- **[docs/USER_GUIDE.md](./docs/USER_GUIDE.md)** -- Using the app: breadcrumbs, workflows, settings, troubleshooting
- **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** -- System design, data flow, and component interactions
- **[docs/API_COMMANDS.md](./docs/API_COMMANDS.md)** -- Reference for every Tauri command

Reference:

- **[docs/BRANCHING_STRATEGY.md](./docs/BRANCHING_STRATEGY.md)** -- Git branching and release conventions
- **[docs/react-query-patterns.md](./docs/react-query-patterns.md)** -- TanStack React Query usage patterns
- **[docs/PREMIERE_PLUGINS.md](./docs/PREMIERE_PLUGINS.md)** -- Install and manage Premiere Pro CEP extensions
- **[docs/theme-architecture.md](./docs/theme-architecture.md)** -- How the 13-theme system works
- **[docs/theme-customization.md](./docs/theme-customization.md)** -- Customising and extending themes
- **[docs/macos-window-styling.md](./docs/macos-window-styling.md)** -- Native window styling and vibrancy
- **[docs/apple-code-signing.md](./docs/apple-code-signing.md)** -- Signing and notarisation setup, with a checklist
- **[CHANGELOG.md](./CHANGELOG.md)** -- Version history and release notes

Manual test procedures, for the cases automated coverage cannot reach:

- **[docs/posterframe-background-verification.md](./docs/posterframe-background-verification.md)**
- **[docs/sprout-folder-picker-manual-verification.md](./docs/sprout-folder-picker-manual-verification.md)**

## Version Bumping

```bash
bun run version:patch   # 1.2.3 -> 1.2.4
bun run version:minor   # 1.2.3 -> 1.3.0
bun run version:major   # 1.2.3 -> 2.0.0
```

These scripts update `package.json`, `Cargo.toml`, and `tauri.conf.json` in one step.

Once a version bump lands on `master`, the Auto Release PR workflow notices that
`package.json` changed, runs the tests, and opens the release PR for you. You do
not create it by hand. See
[docs/BRANCHING_STRATEGY.md](./docs/BRANCHING_STRATEGY.md) for how that PR must
be merged, which is a merge commit and never a squash.
