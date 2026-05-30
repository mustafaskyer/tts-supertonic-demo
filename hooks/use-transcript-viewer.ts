'use client'

import type { RefObject } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CharacterAlignmentResponseModel } from '@elevenlabs/elevenlabs-js/api/types/CharacterAlignmentResponseModel'

type TimedCharacter = {
  text: string
  startTimeSeconds: number
  endTimeSeconds: number
}

export type TranscriptWord = {
  kind: 'word'
  text: string
  segmentIndex: number
  wordIndex: number
  startTimeSeconds: number
  endTimeSeconds: number
}

export type TranscriptGap = {
  kind: 'gap'
  text: string
  segmentIndex: number
  startTimeSeconds: number
  endTimeSeconds: number
}

export type TranscriptSegment = TranscriptWord | TranscriptGap

export type SegmentComposer = (
  alignment: CharacterAlignmentResponseModel,
  options: {
    hideAudioTags: boolean
  },
) => TranscriptSegment[]

export type UseTranscriptViewerResult = {
  audioRef: RefObject<HTMLAudioElement | null>
  alignment: CharacterAlignmentResponseModel
  segments: TranscriptSegment[]
  words: TranscriptWord[]
  spokenSegments: TranscriptSegment[]
  unspokenSegments: TranscriptSegment[]
  currentWord: TranscriptWord | null
  currentSegmentIndex: number
  currentWordIndex: number
  duration: number
  currentTime: number
  isPlaying: boolean
  isScrubbing: boolean
  play: () => void
  pause: () => void
  seekToTime: (time: number) => void
  seekToWord: (word: TranscriptWord) => void
  startScrubbing: () => void
  endScrubbing: () => void
}

type UseTranscriptViewerOptions = {
  alignment: CharacterAlignmentResponseModel
  segmentComposer?: SegmentComposer
  hideAudioTags?: boolean
  timeOffsetSeconds?: number
  onPlay?: () => void
  onPause?: () => void
  onTimeUpdate?: (time: number) => void
  onEnded?: () => void
  onDurationChange?: (duration: number) => void
}

const TAG_START = '['
const TAG_END = ']'
const EPSILON = 0.0001

export function useTranscriptViewer({
  alignment,
  segmentComposer,
  hideAudioTags = true,
  timeOffsetSeconds = 0,
  onPlay,
  onPause,
  onTimeUpdate,
  onEnded,
  onDurationChange,
}: UseTranscriptViewerOptions): UseTranscriptViewerResult {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isScrubbing, setIsScrubbing] = useState(false)

  const segments = useMemo(() => {
    if (segmentComposer) {
      return segmentComposer(alignment, { hideAudioTags })
    }
    return createSegments(alignment, hideAudioTags)
  }, [alignment, hideAudioTags, segmentComposer])

  const words = useMemo(
    () =>
      segments.filter(
        (segment): segment is TranscriptWord => segment.kind === 'word',
      ),
    [segments],
  )

  const alignedCurrentTime = useMemo(
    () => Math.min(duration, Math.max(0, currentTime - timeOffsetSeconds)),
    [currentTime, duration, timeOffsetSeconds],
  )

  const currentSegmentIndex = useMemo(() => {
    if (segments.length === 0) {
      return -1
    }

    const index = segments.findIndex(
      (segment) =>
        alignedCurrentTime >= segment.startTimeSeconds - EPSILON &&
        alignedCurrentTime < segment.endTimeSeconds - EPSILON,
    )

    if (index >= 0) {
      return index
    }

    return alignedCurrentTime >= duration - EPSILON ? segments.length : -1
  }, [alignedCurrentTime, duration, segments])

  const currentWordIndex = useMemo(() => {
    if (words.length === 0) {
      return -1
    }

    return words.findIndex(
      (word) =>
        alignedCurrentTime >= word.startTimeSeconds - EPSILON &&
        alignedCurrentTime < word.endTimeSeconds - EPSILON,
    )
  }, [alignedCurrentTime, words])

  const currentWord = currentWordIndex >= 0 ? words[currentWordIndex] : null

  const spokenSegments = useMemo(() => {
    if (currentSegmentIndex < 0) {
      return alignedCurrentTime >= duration - EPSILON ? segments : []
    }

    const currentSegment = segments[currentSegmentIndex]
    if (!currentSegment) {
      return segments
    }

    if (currentSegment.kind === 'word') {
      return segments.slice(0, currentSegmentIndex)
    }

    if (alignedCurrentTime >= currentSegment.endTimeSeconds - EPSILON) {
      return segments.slice(0, currentSegmentIndex + 1)
    }

    return segments.slice(0, currentSegmentIndex)
  }, [alignedCurrentTime, currentSegmentIndex, duration, segments])

  const unspokenSegments = useMemo(() => {
    if (currentSegmentIndex < 0) {
      return segments
    }

    const currentSegment = segments[currentSegmentIndex]
    if (!currentSegment) {
      return []
    }

    if (currentSegment.kind === 'word') {
      return segments.slice(currentSegmentIndex + 1)
    }

    if (alignedCurrentTime >= currentSegment.endTimeSeconds - EPSILON) {
      return segments.slice(currentSegmentIndex + 1)
    }

    return segments.slice(currentSegmentIndex)
  }, [alignedCurrentTime, currentSegmentIndex, segments])

  const seekToTime = useCallback((time: number) => {
    const audio = audioRef.current
    if (!audio) {
      return
    }

    const nextTime = Number.isFinite(time) ? Math.max(0, time) : 0
    audio.currentTime = nextTime
    setCurrentTime(nextTime)
  }, [])

  const play = useCallback(() => {
    const audio = audioRef.current
    if (!audio) {
      return
    }

    void audio.play().catch(() => {})
  }, [])

  const pause = useCallback(() => {
    audioRef.current?.pause()
  }, [])

  const seekToWord = useCallback(
    (word: TranscriptWord) => {
      seekToTime(word.startTimeSeconds)
    },
    [seekToTime],
  )

  const startScrubbing = useCallback(() => {
    setIsScrubbing(true)
  }, [])

  const endScrubbing = useCallback(() => {
    setIsScrubbing(false)
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) {
      return
    }

    const handlePlay = () => {
      setIsPlaying(true)
      onPlay?.()
    }

    const handlePause = () => {
      setIsPlaying(false)
      onPause?.()
    }

    const handleTimeUpdate = () => {
      const nextTime = audio.currentTime
      if (!isScrubbing) {
        setCurrentTime(nextTime)
      }
      onTimeUpdate?.(nextTime)
    }

    const handleEnded = () => {
      setIsPlaying(false)
      setCurrentTime(audio.duration || currentTime)
      onEnded?.()
    }

    const handleDurationChange = () => {
      const nextDuration = Number.isFinite(audio.duration) ? audio.duration : 0
      setDuration(nextDuration)
      onDurationChange?.(nextDuration)
    }

    audio.addEventListener('play', handlePlay)
    audio.addEventListener('pause', handlePause)
    audio.addEventListener('timeupdate', handleTimeUpdate)
    audio.addEventListener('ended', handleEnded)
    audio.addEventListener('durationchange', handleDurationChange)
    audio.addEventListener('loadedmetadata', handleDurationChange)

    return () => {
      audio.removeEventListener('play', handlePlay)
      audio.removeEventListener('pause', handlePause)
      audio.removeEventListener('timeupdate', handleTimeUpdate)
      audio.removeEventListener('ended', handleEnded)
      audio.removeEventListener('durationchange', handleDurationChange)
      audio.removeEventListener('loadedmetadata', handleDurationChange)
    }
  }, [
    currentTime,
    isScrubbing,
    onDurationChange,
    onEnded,
    onPause,
    onPlay,
    onTimeUpdate,
  ])
  return {
    audioRef,
    alignment,
    segments,
    words,
    spokenSegments,
    unspokenSegments,
    currentWord,
    currentSegmentIndex,
    currentWordIndex,
    duration,
    currentTime,
    isPlaying,
    isScrubbing,
    play,
    pause,
    seekToTime,
    seekToWord,
    startScrubbing,
    endScrubbing,
  }
}

function createSegments(
  alignment: CharacterAlignmentResponseModel,
  hideAudioTags: boolean,
): TranscriptSegment[] {
  const timedCharacters = createTimedCharacters(alignment, hideAudioTags)
  const segments: TranscriptSegment[] = []

  let currentBuffer = ''
  let currentKind: 'word' | 'gap' | null = null
  let currentStart = 0
  let currentEnd = 0
  let wordIndex = 0

  const flush = () => {
    if (!currentKind || currentBuffer.length === 0) {
      return
    }

    const segmentIndex = segments.length
    if (currentKind === 'word') {
      segments.push({
        kind: 'word',
        text: currentBuffer,
        segmentIndex,
        wordIndex,
        startTimeSeconds: currentStart,
        endTimeSeconds: currentEnd,
      })
      wordIndex += 1
    } else {
      segments.push({
        kind: 'gap',
        text: currentBuffer,
        segmentIndex,
        startTimeSeconds: currentStart,
        endTimeSeconds: currentEnd,
      })
    }

    currentBuffer = ''
    currentKind = null
  }

  for (const character of timedCharacters) {
    const nextKind = /\s/.test(character.text) ? 'gap' : 'word'

    if (currentKind && currentKind !== nextKind) {
      flush()
    }

    if (!currentKind) {
      currentKind = nextKind
      currentStart = character.startTimeSeconds
    }

    currentBuffer += character.text
    currentEnd = character.endTimeSeconds
  }

  flush()
  return segments
}

function createTimedCharacters(
  alignment: CharacterAlignmentResponseModel,
  hideAudioTags: boolean,
): TimedCharacter[] {
  const characters = alignment.characters ?? []
  const starts = alignment.characterStartTimesSeconds ?? []
  const ends = alignment.characterEndTimesSeconds ?? []
  const timedCharacters: TimedCharacter[] = []
  let insideTag = false

  for (let index = 0; index < characters.length; index += 1) {
    const text = characters[index] ?? ''
    const startTimeSeconds = starts[index] ?? 0
    const endTimeSeconds = ends[index] ?? startTimeSeconds

    if (hideAudioTags) {
      if (text === TAG_START) {
        insideTag = true
      }

      if (insideTag) {
        if (text === TAG_END) {
          insideTag = false
        }
        continue
      }
    }

    timedCharacters.push({
      text,
      startTimeSeconds,
      endTimeSeconds,
    })
  }

  return timedCharacters
}
