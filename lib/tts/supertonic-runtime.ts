import { env } from '@huggingface/transformers'
import * as ort from 'onnxruntime-web'

import type {
  BackendKind,
  GenerateRequest,
  GenerationMetrics,
  LanguageCode,
  VoiceId,
} from '@/lib/tts/supertonic-types'
import { getVoicePreset } from '@/lib/tts/supertonic-voices'

const REMOTE_MODEL_ROOT =
  'https://huggingface.co/Supertone/supertonic-3/resolve/main/onnx'
const REMOTE_VOICE_STYLE_ROOT =
  'https://huggingface.co/Supertone/supertonic-3/resolve/main/voice_styles'
const RUNTIME_ASSET_CACHE = 'supertonic-runtime-assets-v1'
let localAssetsAvailablePromise: Promise<boolean> | null = null
const HAS_LOCAL_RUNTIME_ASSETS =
  process.env.NEXT_PUBLIC_HAS_LOCAL_SUPERTONIC_ASSETS === 'true'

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

type RuntimeConfig = {
  ae: {
    sample_rate: number
    base_chunk_size: number
  }
  ttl: {
    chunk_compress_factor: number
    latent_dim: number
  }
}

type VoiceStyleJson = {
  style_ttl: {
    dims: number[]
    data: unknown[]
  }
  style_dp: {
    dims: number[]
    data: unknown[]
  }
}

type SessionFactoryResult = {
  backend: BackendKind
  modelRoot: string
  textToSpeech: BrowserTextToSpeech
}

type RuntimeSessionBundle = {
  cfgs: RuntimeConfig
  textProcessor: UnicodeProcessor
  durationPredictor: ort.InferenceSession
  textEncoder: ort.InferenceSession
  vectorEstimator: ort.InferenceSession
  vocoder: ort.InferenceSession
}

export type RuntimeInitResult = {
  backend: BackendKind
}

export type RuntimeGenerateResult = {
  wavBuffer: ArrayBuffer
  metrics: GenerationMetrics
}

export type LoadedVoiceStyle = {
  voiceId: VoiceId
  style: VoiceStyle
}

export class SupertonicRuntime {
  private backend: BackendKind | null = null
  private loadedVoice: LoadedVoiceStyle | null = null
  private textToSpeech: BrowserTextToSpeech | null = null
  private modelRoot: string | null = null

  async initialize(
    onStatus?: (message: string) => void,
  ): Promise<RuntimeInitResult> {
    if (this.backend && this.textToSpeech) {
      return { backend: this.backend }
    }

    configureTransformersEnvironment()

    const providers: BackendKind[] = hasWebGpu() ? ['webgpu', 'wasm'] : ['wasm']
    const modelRoots = await getModelRootCandidates()
    let lastError: Error | null = null

    for (const backend of providers) {
      for (const modelRoot of modelRoots) {
        try {
          onStatus?.(
            `Loading ${backend.toUpperCase()} runtime from ${getModelRootLabel(
              modelRoot,
            )}`,
          )

          const { textToSpeech } = await loadRuntimeBundle(
            modelRoot,
            backend,
            onStatus,
          )

          this.backend = backend
          this.modelRoot = modelRoot
          this.textToSpeech = textToSpeech

          return { backend }
        } catch (error) {
          lastError = toError(error)
        }
      }
    }

    throw (
      lastError ??
      new Error(
        'Unable to initialize Supertonic runtime from local or remote assets',
      )
    )
  }

  async loadVoice(voiceId: VoiceId): Promise<void> {
    const preset = getVoicePreset(voiceId)
    const voiceStyle = await loadVoiceStyle(
      await getVoiceStyleCandidates(preset.stylePath),
    )

    this.loadedVoice = {
      voiceId,
      style: voiceStyle,
    }
  }

  async generate(
    request: GenerateRequest,
    onProgress: (step: number, total: number, message: string) => void,
  ): Promise<RuntimeGenerateResult> {
    if (!this.textToSpeech || !this.backend) {
      throw new Error('Runtime not initialized')
    }

    if (!this.loadedVoice || this.loadedVoice.voiceId !== request.voiceId) {
      await this.loadVoice(request.voiceId)
    }

    const loadedVoice = this.loadedVoice
    if (!loadedVoice || loadedVoice.voiceId !== request.voiceId) {
      throw new Error('Voice style failed to load')
    }

    const startedAt = performance.now()

    const { wav, duration } = await this.textToSpeech.call(
      request.text,
      request.language,
      loadedVoice.style,
      request.steps,
      request.speed,
      0.3,
      (step, total) => {
        onProgress(step, total, `Denoising step ${step} of ${total}`)
      },
    )

    const wavBuffer = writeWavFile(wav, this.textToSpeech.sampleRate)
    const generationSeconds = Number(
      ((performance.now() - startedAt) / 1000).toFixed(2),
    )

    return {
      wavBuffer,
      metrics: {
        durationSeconds: Number(duration[0]?.toFixed(2) ?? 0),
        generationSeconds,
      },
    }
  }
}

class UnicodeProcessor {
  constructor(private readonly indexer: number[]) {}

  call(textList: string[], langList: LanguageCode[]) {
    const processedTexts = textList.map((text, index) =>
      this.preprocessText(text, langList[index]),
    )
    const textIdLengths = processedTexts.map((text) => text.length)
    const maxLen = Math.max(...textIdLengths)

    const textIds = processedTexts.map((text) => {
      const row = new Array<number>(maxLen).fill(0)

      for (let index = 0; index < text.length; index += 1) {
        const codePoint = text.codePointAt(index) ?? 0
        row[index] =
          codePoint < this.indexer.length ? this.indexer[codePoint] ?? -1 : -1
      }

      return row
    })

    return {
      textIds,
      textMask: this.lengthToMask(textIdLengths, maxLen),
    }
  }

  private preprocessText(text: string, lang: LanguageCode) {
    let normalized = text.normalize('NFKD')

    normalized = normalized.replace(
      /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu,
      '',
    )

    const replacements: Record<string, string> = {
      '–': '-',
      '‑': '-',
      '—': '-',
      _: ' ',
      '\u201C': '"',
      '\u201D': '"',
      '\u2018': "'",
      '\u2019': "'",
      '´': "'",
      '`': "'",
      '[': ' ',
      ']': ' ',
      '|': ' ',
      '/': ' ',
      '#': ' ',
      '→': ' ',
      '←': ' ',
    }

    for (const [source, target] of Object.entries(replacements)) {
      normalized = normalized.replaceAll(source, target)
    }

    normalized = normalized.replace(/[♥☆♡©\\]/g, '')

    const expressionReplacements: Record<string, string> = {
      '@': ' at ',
      'e.g.,': 'for example, ',
      'i.e.,': 'that is, ',
    }

    for (const [source, target] of Object.entries(expressionReplacements)) {
      normalized = normalized.replaceAll(source, target)
    }

    normalized = normalized.replace(/ ,/g, ',')
    normalized = normalized.replace(/ \./g, '.')
    normalized = normalized.replace(/ !/g, '!')
    normalized = normalized.replace(/ \?/g, '?')
    normalized = normalized.replace(/ ;/g, ';')
    normalized = normalized.replace(/ :/g, ':')
    normalized = normalized.replace(/ '/g, "'")

    while (normalized.includes(`""`)) {
      normalized = normalized.replace(`""`, `"`)
    }

    while (normalized.includes(`''`)) {
      normalized = normalized.replace(`''`, `'`)
    }

    while (normalized.includes('``')) {
      normalized = normalized.replace('``', '`')
    }

    normalized = normalized.replace(/\s+/g, ' ').trim()

    if (!/[.!?;:,'")\]}…。」』】〉》›»]$/.test(normalized)) {
      normalized += '.'
    }

    if (!LANGUAGE_CODES.has(lang)) {
      throw new Error(`Invalid language: ${lang}`)
    }

    return `<${lang}>${normalized}</${lang}>`
  }

  private lengthToMask(lengths: number[], maxLen = Math.max(...lengths)) {
    return lengths.map((length) => {
      const row = new Array<number>(maxLen).fill(0)

      for (let index = 0; index < Math.min(length, maxLen); index += 1) {
        row[index] = 1
      }

      return [row]
    })
  }
}

class VoiceStyle {
  constructor(readonly ttl: ort.Tensor, readonly dp: ort.Tensor) {}
}

class BrowserTextToSpeech {
  readonly sampleRate: number

  constructor(
    private readonly cfgs: RuntimeConfig,
    private readonly textProcessor: UnicodeProcessor,
    private readonly durationPredictor: ort.InferenceSession,
    private readonly textEncoder: ort.InferenceSession,
    private readonly vectorEstimator: ort.InferenceSession,
    private readonly vocoder: ort.InferenceSession,
  ) {
    this.sampleRate = cfgs.ae.sample_rate
  }

  async call(
    text: string,
    lang: LanguageCode,
    style: VoiceStyle,
    totalStep: number,
    speed = 1.05,
    silenceDuration = 0.3,
    progressCallback?: (step: number, total: number) => void,
  ) {
    if (style.ttl.dims[0] !== 1) {
      throw new Error(
        'Single speaker text to speech only supports a single style',
      )
    }

    const maxLength = lang === 'ko' || lang === 'ja' ? 120 : 300
    const textChunks = chunkText(text, maxLength)

    if (textChunks.length === 0) {
      throw new Error('Enter some text before generating speech')
    }

    const wavSegments: number[] = []
    let durationTotal = 0

    for (const chunk of textChunks) {
      const { wav, duration } = await this.infer(
        [chunk],
        [lang],
        style,
        totalStep,
        speed,
        progressCallback,
      )

      if (wavSegments.length > 0) {
        const silenceLength = Math.floor(silenceDuration * this.sampleRate)
        appendRepeatedValue(wavSegments, 0, silenceLength)
        durationTotal += silenceDuration
      }

      appendNumberArray(wavSegments, wav)
      durationTotal += duration[0] ?? 0
    }

    return {
      wav: wavSegments,
      duration: [durationTotal],
    }
  }

  private async infer(
    textList: string[],
    langList: LanguageCode[],
    style: VoiceStyle,
    totalStep: number,
    speed = 1.05,
    progressCallback?: (step: number, total: number) => void,
  ) {
    const batchSize = textList.length
    const { textIds, textMask } = this.textProcessor.call(textList, langList)
    const textIdsTensor = new ort.Tensor('int64', toBigInt64Array2D(textIds), [
      batchSize,
      textIds[0]?.length ?? 0,
    ])
    const textMaskTensor = new ort.Tensor(
      'float32',
      flatten3DToFloat32(textMask),
      [batchSize, 1, textMask[0]?.[0]?.length ?? 0],
    )

    const durationOutputs = await this.durationPredictor.run({
      text_ids: textIdsTensor,
      style_dp: style.dp,
      text_mask: textMaskTensor,
    })
    const rawDuration = Array.from(
      durationOutputs.duration.data as Float32Array,
    )
    const duration = sanitizeDurations(rawDuration, speed, this.sampleRate)

    const textEncoderOutputs = await this.textEncoder.run({
      text_ids: textIdsTensor,
      style_ttl: style.ttl,
      text_mask: textMaskTensor,
    })
    const textEmbedding = textEncoderOutputs.text_emb

    const noisyLatent = sampleNoisyLatent(
      duration,
      this.sampleRate,
      this.cfgs.ae.base_chunk_size,
      this.cfgs.ttl.chunk_compress_factor,
      this.cfgs.ttl.latent_dim,
    )
    let { xt } = noisyLatent
    const { latentMask } = noisyLatent

    const latentMaskTensor = new ort.Tensor(
      'float32',
      flatten3DToFloat32(latentMask),
      [batchSize, 1, latentMask[0]?.[0]?.length ?? 0],
    )
    const totalStepTensor = new ort.Tensor(
      'float32',
      new Float32Array(batchSize).fill(totalStep),
      [batchSize],
    )

    for (let step = 0; step < totalStep; step += 1) {
      progressCallback?.(step + 1, totalStep)

      const currentStepTensor = new ort.Tensor(
        'float32',
        new Float32Array(batchSize).fill(step),
        [batchSize],
      )
      const xtTensor = new ort.Tensor('float32', flatten3DToFloat32(xt), [
        batchSize,
        xt[0]?.length ?? 0,
        xt[0]?.[0]?.length ?? 0,
      ])

      const vectorOutputs = await this.vectorEstimator.run({
        noisy_latent: xtTensor,
        text_emb: textEmbedding,
        style_ttl: style.ttl,
        latent_mask: latentMaskTensor,
        text_mask: textMaskTensor,
        current_step: currentStepTensor,
        total_step: totalStepTensor,
      })

      xt = reshapeLatent(
        Array.from(vectorOutputs.denoised_latent.data as Float32Array),
        batchSize,
        xt[0]?.length ?? 0,
        xt[0]?.[0]?.length ?? 0,
      )
    }

    const vocoderOutputs = await this.vocoder.run({
      latent: new ort.Tensor('float32', flatten3DToFloat32(xt), [
        batchSize,
        xt[0]?.length ?? 0,
        xt[0]?.[0]?.length ?? 0,
      ]),
    })

    return {
      wav: Array.from(vocoderOutputs.wav_tts.data as Float32Array),
      duration,
    }
  }
}

async function loadRuntimeBundle(
  modelRoot: string,
  backend: BackendKind,
  onStatus?: (message: string) => void,
): Promise<SessionFactoryResult> {
  const bundle = await createRuntimeBundle(modelRoot, backend, onStatus)

  return {
    backend,
    modelRoot,
    textToSpeech: new BrowserTextToSpeech(
      bundle.cfgs,
      bundle.textProcessor,
      bundle.durationPredictor,
      bundle.textEncoder,
      bundle.vectorEstimator,
      bundle.vocoder,
    ),
  }
}

async function createRuntimeBundle(
  modelRoot: string,
  backend: BackendKind,
  onStatus?: (message: string) => void,
): Promise<RuntimeSessionBundle> {
  const sessionOptions = getSessionOptions(backend)

  onStatus?.('Loading model configuration')
  const [cfgs, textProcessor] = await Promise.all([
    fetchJson<RuntimeConfig>(`${modelRoot}/tts.json`),
    loadTextProcessor(modelRoot),
  ])

  const sessionDefinitions = [
    {
      key: 'durationPredictor',
      label: 'duration predictor',
      path: `${modelRoot}/duration_predictor.onnx`,
    },
    {
      key: 'textEncoder',
      label: 'text encoder',
      path: `${modelRoot}/text_encoder.onnx`,
    },
    {
      key: 'vectorEstimator',
      label: 'vector estimator',
      path: `${modelRoot}/vector_estimator.onnx`,
    },
    {
      key: 'vocoder',
      label: 'vocoder',
      path: `${modelRoot}/vocoder.onnx`,
    },
  ] as const

  const loadedSessions = await Promise.all(
    sessionDefinitions.map(async ({ label, path }) => {
      onStatus?.(`Loading ${label}`)
      const modelBuffer = await fetchArrayBuffer(path)
      return ort.InferenceSession.create(modelBuffer, sessionOptions)
    }),
  )

  return {
    cfgs,
    textProcessor,
    durationPredictor: loadedSessions[0],
    textEncoder: loadedSessions[1],
    vectorEstimator: loadedSessions[2],
    vocoder: loadedSessions[3],
  }
}

async function loadTextProcessor(modelRoot: string) {
  const indexer = await fetchJson<number[]>(`${modelRoot}/unicode_indexer.json`)
  return new UnicodeProcessor(indexer)
}

async function loadVoiceStyle(urls: string[]) {
  let lastError: Error | null = null

  for (const url of urls) {
    try {
      const voiceStyle = await fetchJson<VoiceStyleJson>(url)
      const ttlDims = voiceStyle.style_ttl.dims
      const dpDims = voiceStyle.style_dp.dims

      return new VoiceStyle(
        new ort.Tensor(
          'float32',
          flattenUnknownNestedNumbers(voiceStyle.style_ttl.data),
          ttlDims,
        ),
        new ort.Tensor(
          'float32',
          flattenUnknownNestedNumbers(voiceStyle.style_dp.data),
          dpDims,
        ),
      )
    } catch (error) {
      lastError = toError(error)
    }
  }

  throw lastError ?? new Error('Unable to load voice style JSON')
}

function configureTransformersEnvironment() {
  env.allowLocalModels = true
  env.allowRemoteModels = true
  env.useBrowserCache = true
  const wasmConfig = env.backends.onnx.wasm

  if (wasmConfig) {
    wasmConfig.proxy = false
  }
}

function getSessionOptions(
  backend: BackendKind,
): ort.InferenceSession.SessionOptions {
  return {
    executionProviders: [backend],
    graphOptimizationLevel: 'all',
  }
}

async function getModelRootCandidates() {
  if (await hasLocalRuntimeAssets()) {
    return [resolvePublicAssetUrl('/assets/onnx'), REMOTE_MODEL_ROOT]
  }

  return [REMOTE_MODEL_ROOT]
}

async function getVoiceStyleCandidates(stylePath: string) {
  const filename = stylePath.split('/').at(-1)

  if (!filename) {
    return [stylePath]
  }

  const remoteStyleUrl = `${REMOTE_VOICE_STYLE_ROOT}/${filename}`

  if (await hasLocalRuntimeAssets()) {
    return [resolvePublicAssetUrl(stylePath), remoteStyleUrl]
  }

  return [remoteStyleUrl]
}

function getModelRootLabel(modelRoot: string) {
  return modelRoot.startsWith('http') ? 'Hugging Face assets' : 'local assets'
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetchCachedAsset(url)

  if (!response.ok) {
    throw new Error(`Missing asset at ${url}`)
  }

  return (await response.json()) as T
}

async function fetchArrayBuffer(url: string): Promise<ArrayBuffer> {
  const response = await fetchCachedAsset(url)

  if (!response.ok) {
    throw new Error(`Missing asset at ${url}`)
  }

  return response.arrayBuffer()
}

async function fetchCachedAsset(url: string): Promise<Response> {
  const cache = await openRuntimeAssetCache()

  if (cache) {
    const cachedResponse = await cache.match(url)

    if (cachedResponse) {
      return cachedResponse
    }
  }

  const response = await fetch(url, { cache: 'force-cache' })

  if (!response.ok || !cache) {
    return response
  }

  await cache.put(url, response.clone())
  return response
}

async function openRuntimeAssetCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') {
    return null
  }

  try {
    return await caches.open(RUNTIME_ASSET_CACHE)
  } catch {
    return null
  }
}

async function hasLocalRuntimeAssets() {
  if (!HAS_LOCAL_RUNTIME_ASSETS) {
    return false
  }

  if (!localAssetsAvailablePromise) {
    localAssetsAvailablePromise = probeLocalRuntimeAssets()
  }

  return localAssetsAvailablePromise
}

async function probeLocalRuntimeAssets() {
  const localTtsConfigUrl = resolvePublicAssetUrl('/assets/onnx/tts.json')

  try {
    const response = await fetch(localTtsConfigUrl, {
      method: 'HEAD',
      cache: 'no-store',
    })

    return response.ok
  } catch {
    return false
  }
}

function flattenUnknownNestedNumbers(value: unknown[]) {
  const output: number[] = []
  const stack: unknown[] = [...value].reverse()

  while (stack.length > 0) {
    const current = stack.pop()

    if (Array.isArray(current)) {
      for (let index = current.length - 1; index >= 0; index -= 1) {
        stack.push(current[index])
      }
      continue
    }

    output.push(Number(current ?? 0))
  }

  return new Float32Array(output)
}

function flatten3DToFloat32(value: number[][][]) {
  let length = 0

  for (const batch of value) {
    for (const row of batch) {
      length += row.length
    }
  }

  const output = new Float32Array(length)
  let offset = 0

  for (const batch of value) {
    for (const row of batch) {
      output.set(row, offset)
      offset += row.length
    }
  }

  return output
}

function toBigInt64Array2D(value: number[][]) {
  let length = 0

  for (const row of value) {
    length += row.length
  }

  const output = new BigInt64Array(length)
  let offset = 0

  for (const row of value) {
    for (const item of row) {
      output[offset] = BigInt(item)
      offset += 1
    }
  }

  return output
}

function sampleNoisyLatent(
  duration: number[],
  sampleRate: number,
  baseChunkSize: number,
  chunkCompressFactor: number,
  latentDim: number,
) {
  if (duration.length === 0) {
    throw new Error('No duration values were produced for synthesis')
  }

  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error(`Invalid sample rate: ${sampleRate}`)
  }

  const batchSize = duration.length
  const maxDuration = Math.max(...duration)
  const maxWaveLength = Math.floor(maxDuration * sampleRate)
  const waveLengths = duration.map((value) => Math.floor(value * sampleRate))
  const chunkSize = baseChunkSize * chunkCompressFactor
  if (!Number.isFinite(chunkSize) || chunkSize <= 0) {
    throw new Error(`Invalid chunk size: ${chunkSize}`)
  }

  const latentLength = Math.max(
    1,
    Math.floor((maxWaveLength + chunkSize - 1) / chunkSize),
  )
  const latentDimension = latentDim * chunkCompressFactor

  if (!Number.isFinite(latentDimension) || latentDimension <= 0) {
    throw new Error(`Invalid latent dimension: ${latentDimension}`)
  }

  const xt: number[][][] = []

  for (let batchIndex = 0; batchIndex < batchSize; batchIndex += 1) {
    const batchRows: number[][] = []

    for (let dimIndex = 0; dimIndex < latentDimension; dimIndex += 1) {
      const row: number[] = []

      for (let timeIndex = 0; timeIndex < latentLength; timeIndex += 1) {
        const u1 = Math.max(0.0001, Math.random())
        const u2 = Math.random()
        row.push(Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2))
      }

      batchRows.push(row)
    }

    xt.push(batchRows)
  }

  const latentLengths = waveLengths.map((length) =>
    Math.floor((length + chunkSize - 1) / chunkSize),
  )
  const latentMask = latentLengths.map((length) => {
    const row = new Array<number>(latentLength).fill(0)

    for (let index = 0; index < Math.min(length, latentLength); index += 1) {
      row[index] = 1
    }

    return [row]
  })

  for (let batchIndex = 0; batchIndex < batchSize; batchIndex += 1) {
    for (let dimIndex = 0; dimIndex < latentDimension; dimIndex += 1) {
      for (let timeIndex = 0; timeIndex < latentLength; timeIndex += 1) {
        xt[batchIndex]![dimIndex]![timeIndex] *=
          latentMask[batchIndex]?.[0]?.[timeIndex] ?? 0
      }
    }
  }

  return { xt, latentMask }
}

function reshapeLatent(
  values: number[],
  batchSize: number,
  latentDim: number,
  latentLength: number,
) {
  const xt: number[][][] = []
  let index = 0

  for (let batchIndex = 0; batchIndex < batchSize; batchIndex += 1) {
    const batchRows: number[][] = []

    for (let dimIndex = 0; dimIndex < latentDim; dimIndex += 1) {
      const row: number[] = []

      for (let timeIndex = 0; timeIndex < latentLength; timeIndex += 1) {
        row.push(values[index] ?? 0)
        index += 1
      }

      batchRows.push(row)
    }

    xt.push(batchRows)
  }

  return xt
}

function chunkText(text: string, maxLen = 300) {
  const paragraphs = text
    .trim()
    .split(/\n\s*\n+/)
    .filter(Boolean)
  const chunks: string[] = []

  for (const paragraphText of paragraphs) {
    const sentences = paragraphText
      .trim()
      .split(
        /(?<!Mr\.|Mrs\.|Ms\.|Dr\.|Prof\.|Sr\.|Jr\.|Ph\.D\.|etc\.|e\.g\.|i\.e\.|vs\.|Inc\.|Ltd\.|Co\.|Corp\.|St\.|Ave\.|Blvd\.)(?<!\b[A-Z]\.)(?<=[.!?])\s+/,
      )
    let currentChunk = ''

    for (const sentence of sentences) {
      if (currentChunk.length + sentence.length + 1 <= maxLen) {
        currentChunk += `${currentChunk ? ' ' : ''}${sentence}`
      } else {
        if (currentChunk) {
          chunks.push(currentChunk.trim())
        }
        currentChunk = sentence
      }
    }

    if (currentChunk) {
      chunks.push(currentChunk.trim())
    }
  }

  return chunks
}

function appendNumberArray(target: number[], values: number[]) {
  for (let index = 0; index < values.length; index += 1) {
    target.push(values[index] ?? 0)
  }
}

function appendRepeatedValue(target: number[], value: number, count: number) {
  for (let index = 0; index < count; index += 1) {
    target.push(value)
  }
}

function sanitizeDurations(
  values: number[],
  speed: number,
  sampleRate: number,
) {
  const speedScale = Number.isFinite(speed) && speed > 0 ? speed : 1.05
  const minimumDuration = 1 / sampleRate
  const fallbackDuration = 0.12

  return values.map((value) => {
    const normalized = value / speedScale

    if (!Number.isFinite(normalized) || normalized <= minimumDuration) {
      return fallbackDuration
    }

    return normalized
  })
}

export function writeWavFile(audioData: number[], sampleRate: number) {
  const numChannels = 1
  const bitsPerSample = 16
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8
  const blockAlign = (numChannels * bitsPerSample) / 8
  const dataSize = audioData.length * 2
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bitsPerSample, true)
  writeAscii(view, 36, 'data')
  view.setUint32(40, dataSize, true)

  const pcm = new Int16Array(audioData.length)
  for (let index = 0; index < audioData.length; index += 1) {
    const clamped = Math.max(-1, Math.min(1, audioData[index] ?? 0))
    pcm[index] = Math.floor(clamped * 32767)
  }

  new Uint8Array(buffer, 44).set(new Uint8Array(pcm.buffer))
  return buffer
}

function writeAscii(view: DataView, offset: number, value: string) {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index))
  }
}

function hasWebGpu() {
  const navigatorWithGpu = globalThis.navigator as
    | (Navigator & { gpu?: unknown })
    | undefined

  return Boolean(navigatorWithGpu?.gpu)
}

function resolvePublicAssetUrl(path: string) {
  if (/^https?:\/\//.test(path)) {
    return path
  }

  const location = globalThis.location
  if (!location?.origin) {
    return path
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const nextPrefixIndex = location.pathname.indexOf('/_next/')

  if (nextPrefixIndex >= 0) {
    return `${location.origin}${location.pathname.slice(
      0,
      nextPrefixIndex,
    )}${normalizedPath}`
  }

  return `${location.origin}${normalizedPath}`
}

function toError(error: unknown) {
  return error instanceof Error ? error : new Error(String(error))
}
