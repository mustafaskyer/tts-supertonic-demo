import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
} from '@/components/ui/avatar'
import { VoicePreset } from '@/lib/tts/supertonic-types'
import { memo } from 'react'

export const Characters = memo(function Characters({
  voices,
  onClick,
  selectedVoiceId,
}: {
  voices: readonly VoicePreset[]
  onClick?: (voice: VoicePreset) => void
  selectedVoiceId?: string
}) {
  return (
    <AvatarGroup>
      {voices.map((voice) => (
        <Avatar
          key={voice.id}
          size="lg"
          onClick={() => onClick?.(voice)}
          className="z-0 cursor-pointer grayscale transition data-[selected=true]:z-10 data-[selected=true]:grayscale-0 data-[selected=true]:after:border-2 data-[selected=true]:after:border-primary hover:grayscale-0"
          data-selected={voice.id === selectedVoiceId}
        >
          <AvatarImage alt={voice.name} />
          <AvatarFallback>{voice.id}</AvatarFallback>
        </Avatar>
      ))}
    </AvatarGroup>
  )
})
