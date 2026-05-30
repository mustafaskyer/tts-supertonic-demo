# Supertonic TTS Tester

Browser-based text-to-speech tester for Supertonic 3 voices. The app runs
speech synthesis in a Web Worker, uses ONNX Runtime in the browser, and lets you
select a voice, choose a language, enter text, generate WAV audio, and review the
generated output with timing metrics.

## Overview

This is a Next.js app that demonstrates local-first Supertonic text-to-speech in
the browser. The UI starts with preset voice cards and language samples, then
passes generation requests to a worker-backed runtime so the main thread stays
responsive while the model runs.

The runtime prefers local assets when they exist under `public/assets`, then
falls back to the public Supertonic 3 assets on Hugging Face. No server-side TTS
API key is required for the current flow.

## Features

- Voice picker with 10 preset Supertonic styles: `M1`-`M5` and `F1`-`F5`.
- Language selector with sample text for Arabic, English, Korean, Japanese,
  French, German, Spanish, Portuguese, and Italian.
- Browser-side synthesis through `onnxruntime-web` with WebGPU when available
  and WASM fallback.
- Worker command queue for runtime initialization, voice loading, and speech
  generation.
- WAV preview with generated text and audio/generation duration metrics.
- Local asset detection with remote Hugging Face fallback and browser cache use.

## App Structure

```text
app/
  page.tsx              Next.js route entry
  page.client.tsx       Client-side TTS screen composition
hooks/
  use-tts.ts            React state and worker event handling
lib/tts/
  supertonic-client.ts  Worker wrapper
  supertonic-runtime.ts Browser ONNX runtime and asset loading
  supertonic-types.ts   Shared TTS types
  supertonic-voices.ts  Voice presets and language sample text
workers/
  tts-worker.ts         Runtime command queue and worker messages
components/tts/
  *.tsx                 TTS-specific UI controls and output views
components/ui/
  *.tsx                 Shared shadcn/Base UI components
```

## Asset Loading

The app checks for local model assets at:

```text
public/assets/onnx/tts.json
public/assets/onnx/*.onnx
public/assets/voice_styles/*.json
```

If `public/assets/onnx/tts.json` exists, `next.config.ts` exposes
`NEXT_PUBLIC_HAS_LOCAL_SUPERTONIC_ASSETS=true`, and the runtime tries local
assets first. If local assets are missing or fail to load, it falls back to:

```text
https://huggingface.co/Supertone/supertonic-3/resolve/main/onnx
https://huggingface.co/Supertone/supertonic-3/resolve/main/voice_styles
```

The first remote run can be slow because the browser downloads model files.
Fetched assets are cached with the browser Cache API when available.

## Requirements

- Node.js compatible with Next.js 16.
- Bun is preferred because this repository includes `bun.lock`.
- `portless` is used by the dev script to allocate a dynamic port behind the
  stable `localtts.localhost` hostname.
- A modern browser with Web Workers and WebAssembly support.
- WebGPU support is optional. The runtime falls back to WASM.
- Internet access is needed when local Supertonic assets are not present.

## Getting Started

Install dependencies:

```bash
bun install
```

Run the development server:

```bash
bun run dev
```

The `dev` script runs:

Open:

```text
https://localtts.localhost/
```

## Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start Next.js through `portless` and expose it at `localtts.localhost`. |
| `bun run build` | Build the production Next.js app. |
| `bun run start` | Start the production Next.js server after a build. |
| `bun run lint` | Run ESLint. |

## Used Packages

### Runtime and App Framework

| Package | Purpose |
| --- | --- |
| `next` | App Router, build system, metadata, and font loading. |
| `react`, `react-dom` | Client UI, hooks, and rendering. |
| `typescript` | Type checking and shared TTS type definitions. |

### TTS Runtime

| Package | Purpose |
| --- | --- |
| `onnxruntime-web` | Runs Supertonic ONNX sessions in the browser with WebGPU/WASM providers. |
| `@huggingface/transformers` | Configures browser model and ONNX environment behavior. |

### UI System

| Package | Purpose |
| --- | --- |
| `@base-ui/react` | Primitive components used by the shared UI layer. |
| `shadcn` | Component workflow and generated UI conventions. |
| `lucide-react` | Icons used in controls and playback UI. |
| `class-variance-authority` | Variant-driven component class definitions. |
| `clsx`, `tailwind-merge` | Conditional class composition through `cn()`. |
| `tailwindcss`, `@tailwindcss/postcss`, `tw-animate-css` | Styling pipeline and animation utilities. |

### Included UI Helpers

These packages support reusable components in `components/ui`:

- `cmdk`
- `date-fns`
- `embla-carousel-react`
- `input-otp`
- `next-themes`
- `react-day-picker`
- `react-resizable-panels`
- `recharts`
- `sonner`
- `vaul`

### Development Tooling

| Package | Purpose |
| --- | --- |
| `eslint`, `eslint-config-next` | Linting with Next.js defaults. |
| `@types/node`, `@types/react`, `@types/react-dom` | Type declarations. |
| `portless` | Named local development server wrapper used by `bun run dev`. |
| `@elevenlabs/elevenlabs-js` | Type source for transcript viewer alignment data. |

## Notes

- `public/assets` is not currently committed with Supertonic model assets. The
  app can still run by downloading assets from Hugging Face.
- Generation happens in the browser, so performance depends on browser support,
  hardware, and whether WebGPU is available.
- `app/page copy.tsx` appears to be an older or experimental page version. The
  active route uses `app/page.tsx` and `app/page.client.tsx`.
