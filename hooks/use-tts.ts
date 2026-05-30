import { SupertonicClient } from '@/lib/tts/supertonic-client'
import {
  BackendKind,
  GenerationMetrics,
  TtsStatus,
  VoiceId,
  WorkerEvent,
} from '@/lib/tts/supertonic-types'
import {
  DEFAULT_LANGUAGE,
  DEFAULT_VOICE_ID,
  getVoicePreset,
  SAMPLE_TEXT,
  VOICE_PRESETS,
} from '@/lib/tts/supertonic-voices'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

const DEFAULT_SPEED = 1.05
const DEFAULT_STEPS = 8

export function useTts() {
  const clientRef = useRef<SupertonicClient | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const pendingOutputTextRef = useRef('')

  const [status, setStatus] = useState<TtsStatus>('idle')
  const [statusMessage, setStatusMessage] = useState('Booting local runtime')
  const [error, setError] = useState<string | null>(null)
  const [backend, setBackend] = useState<BackendKind | null>(null)
  const [selectedVoiceId, setSelectedVoiceId] =
    useState<VoiceId>(DEFAULT_VOICE_ID)
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE)
  const [text, setText] = useState(SAMPLE_TEXT)
  const [speed, setSpeed] = useState(DEFAULT_SPEED)
  const [steps, setSteps] = useState(DEFAULT_STEPS)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<GenerationMetrics | null>(null)
  const [outputText, setOutputText] = useState('')

  const handleWorkerEvent = useEffectEvent((event: WorkerEvent) => {
    if (event.type === 'status') {
      setStatus(event.status)
      setStatusMessage(event.message)
      if (event.status !== 'error') {
        setError(null)
      }
      return
    }

    if (event.type === 'progress') {
      setStatus('generating')
      setStatusMessage(event.message)
      return
    }

    if (event.type === 'ready') {
      setBackend(event.backend)
      setSelectedVoiceId(event.voiceId)
      setStatus('ready')
      setStatusMessage(`Ready with ${getVoicePreset(event.voiceId).name}`)
      setError(null)
      return
    }

    if (event.type === 'success') {
      const blob = new Blob([event.wavBuffer], { type: 'audio/wav' })
      const nextAudioUrl = URL.createObjectURL(blob)

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
      }

      audioUrlRef.current = nextAudioUrl
      setAudioUrl(nextAudioUrl)
      setMetrics(event.metrics)
      setOutputText(pendingOutputTextRef.current)
      setSelectedVoiceId(event.voiceId)
      setStatus('success')
      setStatusMessage(`Generated with ${getVoicePreset(event.voiceId).name}`)
      setError(null)
      return
    }

    setStatus('error')
    setStatusMessage('Runtime error')
    setError(event.message)
  })

  useEffect(() => {
    const client = new SupertonicClient({
      onEvent(event) {
        handleWorkerEvent(event)
      },
    })

    clientRef.current = client
    client.start()
    client.send({ type: 'init' })

    return () => {
      client.dispose()
      clientRef.current = null

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
        audioUrlRef.current = null
      }
    }
  }, [])

  const clearGeneratedOutput = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }

    pendingOutputTextRef.current = ''
    setAudioUrl(null)
    setMetrics(null)
    setOutputText('')
    setError(null)

    if (backend && status !== 'generating') {
      setStatus('ready')
      setStatusMessage(`Ready with ${getVoicePreset(selectedVoiceId).name}`)
    }
  }, [backend, selectedVoiceId, status])

  const sendVoiceSelection = useCallback(
    (voiceId: VoiceId) => {
      if (status === 'generating') {
        return
      }

      setSelectedVoiceId((currentVoiceId) => {
        if (currentVoiceId === voiceId) {
          return currentVoiceId
        }

        setStatus('loading')
        setStatusMessage(`Loading ${getVoicePreset(voiceId).name}`)
        setError(null)
        clientRef.current?.send({ type: 'loadVoice', voiceId })
        return voiceId
      })
    },
    [status]
  )

  const generateSpeech = useCallback(() => {
    if (!text.trim() || status === 'generating') {
      return
    }

    setStatus('generating')
    setStatusMessage('Preparing synthesis')
    setError(null)
    pendingOutputTextRef.current = text
    clientRef.current?.send({
      type: 'generate',
      payload: {
        text,
        language,
        speed,
        steps,
        voiceId: selectedVoiceId,
      },
    })
  }, [language, selectedVoiceId, speed, status, steps, text])

  const selectedVoice =
    VOICE_PRESETS.find((voice) => voice.id === selectedVoiceId) ??
    VOICE_PRESETS[0]
  const isBusy = status === 'generating'

  return {
    status,
    backend,
    selectedVoice,
    language,
    selectedVoiceId,
    speed,
    steps,
    statusMessage,
    error,
    sendVoiceSelection,
    text,
    setText,
    generateSpeech,
    isBusy,
    setLanguage,
    setSteps,
    clearGeneratedOutput,
    audioUrl,
    outputText,
    metrics,
    setSpeed,
  }
}
