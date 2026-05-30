import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { LANGUAGE_OPTIONS } from '@/lib/tts/supertonic-voices'
import { CheckIcon } from 'lucide-react'

export function LanguageSelector({
  language,
  setLanguage,
}: {
  language: string
  setLanguage: (lang: (typeof LANGUAGE_OPTIONS)[number]['value']) => void
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <h3 className="text-md font-semibold">Select Language</h3>
      <ButtonGroup>
        {LANGUAGE_OPTIONS.map((option) => (
          <Button
            key={option.value}
            variant="outline"
            className={'cursor-pointer'}
            onClick={() => setLanguage(option.value)}
            disabled={language === option.value}
          >
            {option.label}
            {language === option.value && (
              <>
                <span className="sr-only"> (selected)</span>
                <CheckIcon />
              </>
            )}
          </Button>
        ))}
      </ButtonGroup>
    </div>
  )
}
