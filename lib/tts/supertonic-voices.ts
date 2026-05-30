import type {
  LanguageCode,
  VoiceId,
  VoicePreset,
} from '@/lib/tts/supertonic-types'

export const DEFAULT_LANGUAGE: LanguageCode = 'ar'
export const DEFAULT_VOICE_ID: VoiceId = 'F2'

export const LANGUAGE_OPTIONS = [
  { value: 'ar', label: 'Arabic' },
  { value: 'en', label: 'English' },
  { value: 'ko', label: 'Korean' },
  { value: 'ja', label: 'Japanese' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'es', label: 'Spanish' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'it', label: 'Italian' },
] as const satisfies ReadonlyArray<{
  value: LanguageCode
  label: string
}>

export const SAMPLE_TEXT_BY_LANGUAGE = {
  ar: `في صباح هادئ على شاطئ البحر، كانت الأمواج تتحرك بِنُعُومَة وكأنها تَعْزِفُ لحناً متكرراً. جلس الطفل يراقب الْأُفُقَ البعيد، ويتخيل السُّفُنَ الصغيرة وهي تحمل قصصاً من مدن لم يَرَهَا من قبل. كان الهواء مالحاً وَمُنْعِشًا، والشمس تميل ببطء نحو الغروب، لِتُلَوِّنَ السماء بدرجات من البرتقالي والوردي.`,

  en: `What is a paragraph?
Paragraphs are the building blocks of papers. Many students define paragraphs in terms of length: a paragraph is a group of at least five sentences, a paragraph is half a page long, etc. In reality, though, the unity and coherence of ideas among sentences is what constitutes a paragraph. A paragraph is defined as “a group of sentences or a single sentence that forms a unit” (Lunsford and Connors 116). Length and appearance do not determine whether a section in a paper is a paragraph. For instance, in some styles of writing, particularly journalistic styles, a paragraph can be just one sentence long. Ultimately, a paragraph is a sentence or group of sentences that support one main idea. In this handout, we will refer to this as the “controlling idea,” because it controls what happens in the rest of the paragraph.`,
  ko: `이른 아침의 도시는 아직 완전히 깨어나지 않았지만, 거리에는 이미 하루를 준비하는 움직임이 번지고 있었다. 작은 카페에서는 갓 구운 빵 냄새가 퍼졌고, 창가에 앉은 사람들은 조용히 커피를 마시며 각자의 생각에 잠겨 있었다. 짧은 순간이지만, 그 시간은 하루 전체를 부드럽게 시작하게 만드는 여유를 주었다.`,
  ja: `雨上がりの公園には、やわらかな光がゆっくりと差し込んでいました。濡れた木々の葉はきらきらと輝き、風が吹くたびに小さな雫が静かに落ちていきます。ベンチに座った人々は、忙しい日常を少しだけ忘れ、その穏やかな景色を眺めていました。`,
  fr: `Au coeur de la ville, le petit cafe s'animait des les premieres heures du matin. Les tasses s'entrechoquaient doucement, une odeur de pain chaud flottait dans l'air, et les conversations se melaient au bruit de la rue. Chacun semblait y trouver une pause simple, presque familiere, avant de reprendre le rythme de la journee.`,
  de: `Am fruehen Morgen lag ueber dem Park noch eine ruhige Stille. Auf den Wegen glitzerte das Licht zwischen den Baeumen, waehrend die ersten Spaziergaenger langsam an den Beeten vorbeigingen. Fuer einen kurzen Moment schien die Stadt innezuhalten, bevor der Tag mit voller Geschwindigkeit begann.`,
  es: `Al caer la tarde, la plaza del barrio se llenaba de conversaciones, pasos tranquilos y el sonido lejano de la musica. Los ninos jugaban cerca de la fuente, mientras las familias se reunian para compartir el final del dia. Todo parecia sencillo, pero precisamente en esa calma estaba su encanto.`,
  pt: `No fim da tarde, a luz dourada atravessava as janelas e deixava a sala mais acolhedora. Do lado de fora, a rua seguia movimentada, mas ali dentro havia uma pausa tranquila, quase silenciosa. Era o tipo de momento simples que faz o dia parecer mais leve e mais humano.`,
  it: `Nel cuore del pomeriggio, la piazza si riempiva lentamente di voci, passi leggeri e profumo di caffe. Le persone si fermavano qualche minuto a parlare, osservando il sole riflettersi sulle facciate degli edifici. In quella scena quotidiana c'era una calma discreta, ma sorprendentemente viva.`,
} as const satisfies Record<(typeof LANGUAGE_OPTIONS)[number]['value'], string>

export function getSampleText(
  language: (typeof LANGUAGE_OPTIONS)[number]['value'],
) {
  return SAMPLE_TEXT_BY_LANGUAGE[language]
}

export const SAMPLE_TEXT = getSampleText(DEFAULT_LANGUAGE)

const AVATAR_PALETTE = [
  ['#16324f', '#4f8cff'],
  ['#2c1633', '#cb6ce6'],
  ['#143a2a', '#4dd4ac'],
  ['#3a1f0f', '#ff9f43'],
  ['#1d2b53', '#7f8cff'],
] as const

type VoicePresetFor<K extends VoiceId> = Readonly<
  Omit<VoicePreset, 'id' | 'stylePath'>
> & {
  readonly id: K
  readonly stylePath: `/assets/voice_styles/${K}.json`
}

type VoicePresetMap = {
  [K in VoiceId]: VoicePresetFor<K>
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      case "'":
        return '&apos;'
      default:
        return character
    }
  })
}

function createAvatarDataUri(voiceId: VoiceId, label: string): string {
  const index = voiceId.charCodeAt(0) + Number(voiceId.slice(1))
  const [startColor, endColor] = AVATAR_PALETTE[index % AVATAR_PALETTE.length]
  const angle = (index * 47) % 360
  const initials = label
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const safeLabel = escapeXml(label)
  const safeInitials = escapeXml(initials)

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" role="img" aria-label="${safeLabel}">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle})">
          <stop offset="0%" stop-color="${startColor}" />
          <stop offset="100%" stop-color="${endColor}" />
        </linearGradient>
      </defs>
      <rect width="160" height="160" rx="80" fill="url(#g)" />
      <circle cx="80" cy="58" r="24" fill="#ffffff" fill-opacity="0.92" />
      <path d="M44 132c7-19 22-29 36-29s29 10 36 29" fill="#ffffff" fill-opacity="0.92" />
      <text x="80" y="100" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="${startColor}">
        ${safeInitials}
      </text>
    </svg>
  `

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg.trim())}`
}

const VOICE_PRESET_MAP = {
  M1: {
    id: 'M1',
    name: 'Male 1',
    descriptor: 'Grounded and neutral',
    avatarSrc: createAvatarDataUri('M1', 'Male 1'),
    stylePath: '/assets/voice_styles/M1.json',
  },
  M2: {
    id: 'M2',
    name: 'Male 2',
    descriptor: 'Brighter and conversational',
    avatarSrc: createAvatarDataUri('M2', 'Male 2'),
    stylePath: '/assets/voice_styles/M2.json',
  },
  M3: {
    id: 'M3',
    name: 'Male 3',
    descriptor: 'Dense and broadcast-like',
    avatarSrc: createAvatarDataUri('M3', 'Male 3'),
    stylePath: '/assets/voice_styles/M3.json',
  },
  M4: {
    id: 'M4',
    name: 'Male 4',
    descriptor: 'Crisp and energetic',
    avatarSrc: createAvatarDataUri('M4', 'Male 4'),
    stylePath: '/assets/voice_styles/M4.json',
  },
  M5: {
    id: 'M5',
    name: 'Male 5',
    descriptor: 'Deep and present',
    avatarSrc: createAvatarDataUri('M5', 'Male 5'),
    stylePath: '/assets/voice_styles/M5.json',
  },
  F1: {
    id: 'F1',
    name: 'Female 1',
    descriptor: 'Clear and soft',
    avatarSrc: createAvatarDataUri('F1', 'Female 1'),
    stylePath: '/assets/voice_styles/F1.json',
  },
  F2: {
    id: 'F2',
    name: 'Female 2',
    descriptor: 'Warm and polished',
    avatarSrc: createAvatarDataUri('F2', 'Female 2'),
    stylePath: '/assets/voice_styles/F2.json',
  },
  F3: {
    id: 'F3',
    name: 'Female 3',
    descriptor: 'Bright and lively',
    avatarSrc: createAvatarDataUri('F3', 'Female 3'),
    stylePath: '/assets/voice_styles/F3.json',
  },
  F4: {
    id: 'F4',
    name: 'Female 4',
    descriptor: 'Measured and calm',
    avatarSrc: createAvatarDataUri('F4', 'Female 4'),
    stylePath: '/assets/voice_styles/F4.json',
  },
  F5: {
    id: 'F5',
    name: 'Female 5',
    descriptor: 'Airy and expressive',
    avatarSrc: createAvatarDataUri('F5', 'Female 5'),
    stylePath: '/assets/voice_styles/F5.json',
  },
} as const satisfies VoicePresetMap

export const VOICE_PRESETS = Object.values(VOICE_PRESET_MAP) as ReadonlyArray<
  VoicePresetMap[VoiceId]
>

export function getVoicePreset<K extends VoiceId>(
  voiceId: K,
): VoicePresetMap[K] {
  return VOICE_PRESET_MAP[voiceId]
}
