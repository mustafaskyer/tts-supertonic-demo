export type BackendKind = "webgpu" | "wasm";

export type TtsStatus =
  | "idle"
  | "loading"
  | "ready"
  | "generating"
  | "success"
  | "error";

export type VoiceId =
  | "M1"
  | "M2"
  | "M3"
  | "M4"
  | "M5"
  | "F1"
  | "F2"
  | "F3"
  | "F4"
  | "F5";

export type LanguageCode =
  | "ar"
  | "bg"
  | "cs"
  | "da"
  | "de"
  | "el"
  | "en"
  | "es"
  | "et"
  | "fi"
  | "fr"
  | "hi"
  | "hr"
  | "hu"
  | "id"
  | "it"
  | "ja"
  | "ko"
  | "lt"
  | "lv"
  | "nl"
  | "pl"
  | "pt"
  | "ro"
  | "ru"
  | "sk"
  | "sl"
  | "sv"
  | "tr"
  | "uk"
  | "vi"
  | "na";

export type VoicePreset = {
  readonly id: VoiceId;
  readonly name: string;
  readonly descriptor: string;
  readonly avatarSrc: string;
  readonly stylePath: `/assets/voice_styles/${VoiceId}.json`;
};

export type GenerateRequest = {
  text: string;
  language: LanguageCode;
  speed: number;
  steps: number;
  voiceId: VoiceId;
};

export type GenerationMetrics = {
  durationSeconds: number;
  generationSeconds: number;
};

export type WorkerCommand =
  | { type: "init" }
  | { type: "loadVoice"; voiceId: VoiceId }
  | { type: "generate"; payload: GenerateRequest };

export type WorkerEvent =
  | { type: "status"; status: TtsStatus; message: string }
  | { type: "progress"; step: number; total: number; message: string }
  | { type: "ready"; backend: BackendKind; voiceId: VoiceId }
  | {
      type: "success";
      wavBuffer: ArrayBuffer;
      metrics: GenerationMetrics;
      voiceId: VoiceId;
    }
  | { type: "error"; message: string };
