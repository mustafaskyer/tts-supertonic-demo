import { existsSync } from "node:fs"
import { join } from "node:path"

import type { NextConfig } from "next"

const hasLocalSupertonicAssets = existsSync(
  join(process.cwd(), "public", "assets", "onnx", "tts.json"),
)

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_HAS_LOCAL_SUPERTONIC_ASSETS: hasLocalSupertonicAssets
      ? "true"
      : "false",
  },
}

export default nextConfig
