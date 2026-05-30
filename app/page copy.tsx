"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"

import { AdvancedControls } from "@/components/tts/advanced-controls"
import { PromptComposer } from "@/components/tts/prompt-composer"
import { ResultPlayer } from "@/components/tts/result-player"
import { RuntimeStatus } from "@/components/tts/runtime-status"
import { VoicePicker } from "@/components/tts/voice-picker"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { SupertonicClient } from "@/lib/tts/supertonic-client"
import type {
  BackendKind,
  GenerationMetrics,
  TtsStatus,
  VoiceId,
  WorkerEvent,
} from "@/lib/tts/supertonic-types"
import {
  DEFAULT_LANGUAGE,
  DEFAULT_VOICE_ID,
  LANGUAGE_OPTIONS,
  SAMPLE_TEXT,
  VOICE_PRESETS,
  getVoicePreset,
} from "@/lib/tts/supertonic-voices"

const DEFAULT_SPEED = 1.05
const DEFAULT_STEPS = 8

export default function Home() {
  const clientRef = useRef<SupertonicClient | null>(null)
  const audioUrlRef = useRef<string | null>(null)

  const [status, setStatus] = useState<TtsStatus>("idle")
  const [statusMessage, setStatusMessage] = useState("Booting local runtime")
  const [error, setError] = useState<string | null>(null)
  const [backend, setBackend] = useState<BackendKind | null>(null)
  const [selectedVoiceId, setSelectedVoiceId] = useState<VoiceId>(DEFAULT_VOICE_ID)
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE)
  const [text, setText] = useState(SAMPLE_TEXT)
  const [speed, setSpeed] = useState(DEFAULT_SPEED)
  const [steps, setSteps] = useState(DEFAULT_STEPS)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<GenerationMetrics | null>(null)

  const handleWorkerEvent = useEffectEvent((event: WorkerEvent) => {
    if (event.type === "status") {
      setStatus(event.status)
      setStatusMessage(event.message)
      if (event.status !== "error") {
        setError(null)
      }
      return
    }

    if (event.type === "progress") {
      setStatus("generating")
      setStatusMessage(event.message)
      return
    }

    if (event.type === "ready") {
      setBackend(event.backend)
      setSelectedVoiceId(event.voiceId)
      setStatus("ready")
      setStatusMessage(`Ready with ${getVoicePreset(event.voiceId).name}`)
      setError(null)
      return
    }

    if (event.type === "success") {
      const blob = new Blob([event.wavBuffer], { type: "audio/wav" })
      const nextAudioUrl = URL.createObjectURL(blob)

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
      }

      audioUrlRef.current = nextAudioUrl
      setAudioUrl(nextAudioUrl)
      setMetrics(event.metrics)
      setSelectedVoiceId(event.voiceId)
      setStatus("success")
      setStatusMessage(`Generated with ${getVoicePreset(event.voiceId).name}`)
      setError(null)
      return
    }

    setStatus("error")
    setStatusMessage("Runtime error")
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
    client.send({ type: "init" })

    return () => {
      client.dispose()
      clientRef.current = null

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
        audioUrlRef.current = null
      }
    }
  }, [])

  function sendVoiceSelection(voiceId: VoiceId) {
    if (status === "generating") {
      return
    }

    setSelectedVoiceId(voiceId)
    setStatus("loading")
    setStatusMessage(`Loading ${getVoicePreset(voiceId).name}`)
    setError(null)
    clientRef.current?.send({ type: "loadVoice", voiceId })
  }

  function generateSpeech() {
    if (!text.trim() || status === "generating") {
      return
    }

    setStatus("generating")
    setStatusMessage("Preparing synthesis")
    setError(null)
    clientRef.current?.send({
      type: "generate",
      payload: {
        text,
        language,
        speed,
        steps,
        voiceId: selectedVoiceId,
      },
    })
  }

  const selectedVoice =
    VOICE_PRESETS.find((voice) => voice.id === selectedVoiceId) ?? VOICE_PRESETS[0]
  const isBusy = status === "loading" || status === "generating"

  return (
    <main className="supertonic-shell flex-1">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
          <Card className="supertonic-hero overflow-hidden border-0 p-0">
            <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.15fr_0.85fr] lg:p-10">
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <Badge className="rounded-full px-3 py-1.5 text-xs tracking-[0.24em] uppercase">
                    Supertonic 3
                  </Badge>
                  <RuntimeStatus backend={backend} status={status} />
                </div>

                <div className="space-y-4">
                  <p className="text-sm font-medium tracking-[0.24em] text-foreground/70 uppercase">
                    Browser TTS Lab
                  </p>
                  <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
                    Test Arabic-first voices with local Supertonic synthesis.
                  </h1>
                  <p className="max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
                    Pick a preset character, adjust denoising and speed, then generate
                    speech directly in the browser with WebGPU or WASM fallback.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                  <Badge variant="secondary" className="rounded-full px-3 py-1.5">
                    10 preset voices
                  </Badge>
                  <Badge variant="secondary" className="rounded-full px-3 py-1.5">
                    31 languages
                  </Badge>
                  <Badge variant="secondary" className="rounded-full px-3 py-1.5">
                    Local-first assets
                  </Badge>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-[2rem] border border-white/60 bg-white/72 p-6 shadow-sm backdrop-blur">
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">Featured character</p>
                  <div className="space-y-1">
                    <h2 className="text-3xl font-semibold tracking-tight">
                      {selectedVoice?.name ?? "Preset voice"}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {selectedVoice?.descriptor ??
                        "Choose a character to load a Supertonic style preset."}
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <Separator />
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Language</dt>
                      <dd className="mt-1 font-medium">
                        {LANGUAGE_OPTIONS.find((option) => option.value === language)?.label}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Voice ID</dt>
                      <dd className="mt-1 font-medium">{selectedVoiceId}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Speed</dt>
                      <dd className="mt-1 font-medium">{speed.toFixed(2)}x</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Steps</dt>
                      <dd className="mt-1 font-medium">{steps}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </Card>

          <Card className="border-border/70 bg-card/88 p-6 shadow-sm">
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-medium tracking-[0.24em] text-foreground/60 uppercase">
                  Runtime note
                </p>
                <h2 className="text-2xl font-semibold tracking-tight">
                  Local by default, remote when assets are absent
                </h2>
              </div>

              <p className="text-sm leading-7 text-muted-foreground">
                The worker resolves `public/assets/onnx` and `public/assets/voice_styles`
                first. If those files are not present, it falls back to the official
                Supertonic 3 Hugging Face assets so the page remains usable.
              </p>

              <div className="rounded-3xl border border-border/70 bg-muted/35 p-4 text-sm">
                <div className="font-medium">Current status</div>
                <div className="mt-2 text-muted-foreground">{statusMessage}</div>
                {error ? (
                  <div className="mt-3 rounded-2xl bg-destructive/10 px-3 py-2 text-destructive">
                    {error}
                  </div>
                ) : null}
              </div>
            </div>
          </Card>
        </section>

        <VoicePicker
          voices={VOICE_PRESETS}
          selectedVoiceId={selectedVoiceId}
          onSelect={sendVoiceSelection}
          busy={status === "generating"}
        />

        <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <PromptComposer
            text={text}
            onTextChange={setText}
            onUseSample={() => setText(SAMPLE_TEXT)}
            onGenerate={generateSpeech}
            isBusy={isBusy}
          />

          <div className="grid gap-6">
            <AdvancedControls
              language={language}
              speed={speed}
              steps={steps}
              backend={backend}
              status={status}
              onLanguageChange={setLanguage}
              onSpeedChange={setSpeed}
              onStepsChange={setSteps}
              options={LANGUAGE_OPTIONS}
              busy={isBusy}
            />
            <ResultPlayer
              audioUrl={audioUrl}
              metrics={metrics}
              error={error}
              statusMessage={statusMessage}
            />
          </div>
        </section>
      </div>
    </main>
  )
}
