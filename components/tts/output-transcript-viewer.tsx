'use client'

import { memo, useMemo } from 'react'
import { PauseIcon, PlayIcon } from 'lucide-react'
import type { CharacterAlignmentResponseModel } from '@elevenlabs/elevenlabs-js/api/types/CharacterAlignmentResponseModel'

import {
  TranscriptViewerAudio,
  TranscriptViewerContainer,
  TranscriptViewerPlayPauseButton,
  TranscriptViewerScrubBar,
  TranscriptViewerWords,
} from '@/components/ui/transcript-viewer'

const OUTPUT_TRANSCRIPT_TIME_OFFSET_SECONDS = 0.45

type OutputTranscriptViewerProps = {
  audioUrl: string
  durationSeconds: number
  text: string
}

export const OutputTranscriptViewer = memo(function OutputTranscriptViewer({
  audioUrl,
  durationSeconds,
  text,
}: OutputTranscriptViewerProps) {
  const alignment = useMemo(
    () => createTranscriptAlignment(text, durationSeconds),
    [durationSeconds, text],
  )

  return (
    <TranscriptViewerContainer
      key={audioUrl}
      audioSrc={audioUrl}
      audioType="audio/wav"
      alignment={alignment}
      timeOffsetSeconds={OUTPUT_TRANSCRIPT_TIME_OFFSET_SECONDS}
      className="space-y-5 rounded-2xl border border-border/70 bg-muted/20 p-5"
    >
      <TranscriptViewerAudio className="sr-only" />
      <TranscriptViewerWords
        className="max-h-56 overflow-y-auto text-base leading-8 sm:text-lg"
        wordClassNames="rounded-md px-1 py-0.5"
        gapClassNames="whitespace-pre-wrap"
      />
      <div className="flex flex-col gap-3">
        <TranscriptViewerScrubBar />
        <TranscriptViewerPlayPauseButton
          className="w-full"
          size="default"
        >
          {({ isPlaying }) => (
            <>
              {isPlaying ? (
                <>
                  <PauseIcon className="size-4" />
                  Pause output voice
                </>
              ) : (
                <>
                  <PlayIcon className="size-4" />
                  Play output voice
                </>
              )}
            </>
          )}
        </TranscriptViewerPlayPauseButton>
      </div>
    </TranscriptViewerContainer>
  )
})

function createTranscriptAlignment(
  text: string,
  durationSeconds: number,
): CharacterAlignmentResponseModel {
  const normalizedText = text.replace(/\r\n/g, '\n')
  const characters = Array.from(normalizedText)

  if (characters.length === 0) {
    return {
      characters: [],
      characterStartTimesSeconds: [],
      characterEndTimesSeconds: [],
    }
  }

  const safeDuration = Number.isFinite(durationSeconds)
    ? Math.max(durationSeconds, 0)
    : 0
  const totalWeight = characters.reduce(
    (sum, character) => sum + getCharacterWeight(character),
    0,
  )

  const characterStartTimesSeconds: number[] = []
  const characterEndTimesSeconds: number[] = []
  let cursor = 0

  for (let index = 0; index < characters.length; index += 1) {
    const weight = getCharacterWeight(characters[index] ?? '')
    const slice = totalWeight > 0 ? (safeDuration * weight) / totalWeight : 0
    const start = cursor
    const end = index === characters.length - 1 ? safeDuration : cursor + slice

    characterStartTimesSeconds.push(start)
    characterEndTimesSeconds.push(end)
    cursor = end
  }

  return {
    characters,
    characterStartTimesSeconds,
    characterEndTimesSeconds,
  }
}

function getCharacterWeight(character: string) {
  if (/\s/.test(character)) {
    return 0.35
  }

  if (/[.,!?;:]/.test(character) || /[،؛؟]/.test(character)) {
    return 0.5
  }

  return 1
}
