'use client'

import { memo, useId } from 'react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

type PromptComposerProps = {
  text: string
  onTextChange: (value: string) => void
  onGenerate: () => void
  isBusy: boolean
}

export const PromptComposer = memo(function PromptComposer({
  text,
  onTextChange,
  onGenerate,
  isBusy,
}: PromptComposerProps) {
  const promptId = useId()

  return (
    <Card className="space-y-4 border-border/70 bg-white p-6 h-fit">
      <label
        className="sr-only"
        htmlFor={promptId}
      >
        Prompt text
      </label>
      <Textarea
        id={promptId}
        name="ttsPrompt"
        aria-label="Prompt text"
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        placeholder="Type text to synthesize..."
        className={cn('min-h-52 resize-y', isBusy && 'opacity-80')}
        disabled={isBusy}
      />

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {text.length} characters
        </p>
        <Button
          type="button"
          onClick={onGenerate}
          disabled={isBusy || text.trim().length === 0}
        >
          {isBusy ? 'Generating...' : 'Generate speech'}
        </Button>
      </div>
    </Card>
  )
})
