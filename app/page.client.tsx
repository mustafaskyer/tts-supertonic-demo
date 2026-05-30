'use client'
import { useTts } from '@/hooks/use-tts'
import { LanguageSelector } from '@/components/tts/language-selector'
import { PromptComposer } from '@/components/tts/prompt-composer'
import { ResultPlayer } from '@/components/tts/result-player'
import { VoicePicker } from '@/components/tts/voice-picker'
import {
  getSampleText,
  VOICE_PRESETS,
} from '@/lib/tts/supertonic-voices'
import { useCallback } from 'react'

export function PageClient() {
  const {
    status,
    language,
    selectedVoiceId,
    statusMessage,
    error,
    sendVoiceSelection,
    text,
    setText,
    generateSpeech,
    isBusy,
    setLanguage,
    clearGeneratedOutput,
    audioUrl,
    outputText,
    metrics,
  } = useTts()
  const handleLanguageChange = useCallback(
    (nextLanguage: Parameters<typeof setLanguage>[0]) => {
      clearGeneratedOutput()
      setLanguage(nextLanguage)
      setText(getSampleText(nextLanguage))
    },
    [clearGeneratedOutput, setLanguage, setText],
  )

  return (
    <main className="bg-white flex-1">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className={'flex flex-col items-start gap-y-6 border p-6'}>
          <VoicePicker
            voices={VOICE_PRESETS}
            selectedVoiceId={selectedVoiceId}
            onSelect={sendVoiceSelection}
            busy={status === 'generating'}
          />

          <LanguageSelector
            setLanguage={handleLanguageChange}
            language={language}
          />
        </div>

        <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <PromptComposer
            text={text}
            onTextChange={setText}
            onGenerate={generateSpeech}
            isBusy={isBusy}
          />

          <div className="grid gap-6">
            <ResultPlayer
              audioUrl={audioUrl}
              outputText={outputText}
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
