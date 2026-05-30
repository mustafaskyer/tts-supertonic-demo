'use client'

import { memo, useId } from 'react'

import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'

import type { LanguageCode } from '@/lib/tts/supertonic-types'

type AdvancedControlsProps = {
  language: LanguageCode
  speed: number
  steps: number
  onLanguageChange: (language: LanguageCode) => void
  onSpeedChange: (speed: number) => void
  onStepsChange: (steps: number) => void
  options: ReadonlyArray<{ value: LanguageCode; label: string }>
  disabled?: boolean
  busy?: boolean
}

export const AdvancedControls = memo(function AdvancedControls({
  language,
  speed,
  steps,
  onLanguageChange,
  onSpeedChange,
  onStepsChange,
  options,
  disabled = false,
  busy = false,
}: AdvancedControlsProps) {
  const isInteractive = !disabled && !busy
  const languageSelectId = useId()
  const speedSliderId = useId()
  const stepsSliderId = useId()

  return (
    <Card className="space-y-5 border-border/70 p-6 bg-white">
      <div>
        <h3 className="text-lg font-semibold">Advanced controls</h3>
        <p className="text-sm text-muted-foreground">
          Tune language, speed, and denoising steps.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor={languageSelectId}>Language</Label>
        <Select
          value={language}
          onValueChange={(value) => {
            if (isLanguageCode(value)) {
              onLanguageChange(value)
            }
          }}
          disabled={!isInteractive}
        >
          <SelectTrigger
            id={languageSelectId}
            aria-label="Language"
          >
            <SelectValue placeholder="Select a language" />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label id={speedSliderId}>Speed</Label>
          <span className="text-sm text-muted-foreground">
            {speed.toFixed(2)}
          </span>
        </div>
        <Slider
          aria-labelledby={speedSliderId}
          aria-label="Speed"
          min={0.9}
          max={1.5}
          step={0.05}
          value={[speed]}
          onValueChange={(value) => onSpeedChange(value[0] ?? 1.05)}
          disabled={!isInteractive}
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label id={stepsSliderId}>Steps</Label>
          <span className="text-sm text-muted-foreground">{steps}</span>
        </div>
        <Slider
          aria-labelledby={stepsSliderId}
          aria-label="Steps"
          min={4}
          max={16}
          step={1}
          value={[steps]}
          onValueChange={(value) => onStepsChange(value[0] ?? 8)}
          disabled={!isInteractive}
        />
      </div>
    </Card>
  )
})

function isLanguageCode(value: string): value is LanguageCode {
  return LANGUAGE_CODES.has(value as LanguageCode)
}

const LANGUAGE_CODES = new Set<LanguageCode>([
  'ar',
  'bg',
  'cs',
  'da',
  'de',
  'el',
  'en',
  'es',
  'et',
  'fi',
  'fr',
  'hi',
  'hr',
  'hu',
  'id',
  'it',
  'ja',
  'ko',
  'lt',
  'lv',
  'nl',
  'pl',
  'pt',
  'ro',
  'ru',
  'sk',
  'sl',
  'sv',
  'tr',
  'uk',
  'vi',
  'na',
])
