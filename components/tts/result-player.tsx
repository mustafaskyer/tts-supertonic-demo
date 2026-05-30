import { Card } from '@/components/ui/card'
import { OutputTranscriptViewer } from '@/components/tts/output-transcript-viewer'
import { memo } from 'react'

import type { GenerationMetrics } from '@/lib/tts/supertonic-types'

type ResultPlayerProps = {
  audioUrl: string | null
  outputText: string
  metrics: GenerationMetrics | null
  error: string | null
  statusMessage: string
}

export const ResultPlayer = memo(function ResultPlayer({
  audioUrl,
  outputText,
  metrics,
  error,
  statusMessage,
}: ResultPlayerProps) {
  return (
    <Card className="space-y-4 border-border/70 bg-white p-6">
      <div>
        <h3 className="text-lg font-semibold">Output</h3>
        <p
          className="text-sm text-muted-foreground"
          aria-live="polite"
          role="status"
        >
          {statusMessage}
        </p>
      </div>

      {audioUrl && metrics && outputText.trim() ? (
        <OutputTranscriptViewer
          audioUrl={audioUrl}
          durationSeconds={metrics.durationSeconds}
          text={outputText}
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-border/70 bg-muted/30 p-6 text-sm text-muted-foreground">
          Generate speech to preview audio here.
        </div>
      )}

      {metrics ? (
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl border border-border/70 bg-muted/40 p-4">
            <div className="text-muted-foreground">Audio length</div>
            <div className="mt-1 font-medium">
              {metrics.durationSeconds.toFixed(2)}s
            </div>
          </div>
          <div className="rounded-2xl border border-border/70 bg-muted/40 p-4">
            <div className="text-muted-foreground">Generation time</div>
            <div className="mt-1 font-medium">
              {metrics.generationSeconds.toFixed(2)}s
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p
          className="text-sm text-destructive"
          role="alert"
          aria-live="assertive"
        >
          {error}
        </p>
      ) : null}
    </Card>
  )
})
