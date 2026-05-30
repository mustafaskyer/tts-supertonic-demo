import { memo } from 'react'

import { Card } from '@/components/ui/card'

import type { BackendKind, TtsStatus } from '@/lib/tts/supertonic-types'

type RuntimeStatusProps = {
  backend: BackendKind | null
  status: TtsStatus
}

export const RuntimeStatus = memo(function RuntimeStatus({
  backend,
  status,
}: RuntimeStatusProps) {
  return (
    <Card className="border-border/70 bg-white p-6 text-sm">
      <div className="font-medium">Runtime</div>
      <div className="mt-1 text-muted-foreground">
        Status: {status}
        {backend ? `- Backend: ${backend.toUpperCase()}` : ''}
      </div>
    </Card>
  )
})
