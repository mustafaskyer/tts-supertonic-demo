'use client'

import { Characters } from '@/components/tts/characters'
import { Card } from '@/components/ui/card'
import { memo, useCallback } from 'react'

import type { VoiceId, VoicePreset } from '@/lib/tts/supertonic-types'

type VoicePickerProps = {
  voices: readonly VoicePreset[]
  selectedVoiceId: VoiceId
  onSelect: (voiceId: VoiceId) => void
  disabled?: boolean
  busy?: boolean
}

export const VoicePicker = memo(function VoicePicker({
  voices,
  selectedVoiceId,
  onSelect,
  disabled = false,
  busy = false,
}: VoicePickerProps) {
  const handleVoiceClick = useCallback(
    (voice: VoicePreset) => {
      if (disabled || busy) {
        return
      }

      onSelect(voice.id)
    },
    [busy, disabled, onSelect],
  )

  if (voices.length === 0) {
    return (
      <Card className="border-border/70 bg-card/90 p-6">
        <div className="space-y-1">
          <h3 className="text-md font-semibold">Voices</h3>
          <p className="text-sm text-muted-foreground">
            No voice presets are available.
          </p>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-2">
      <h1 className="text-md font-bold">Select a voice</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Characters
          voices={voices}
          onClick={handleVoiceClick}
          selectedVoiceId={selectedVoiceId}
        />
      </div>
    </div>
  )
})
