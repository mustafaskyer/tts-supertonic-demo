/// <reference lib="webworker" />

import { DEFAULT_VOICE_ID } from "@/lib/tts/supertonic-voices";
import { SupertonicRuntime } from "@/lib/tts/supertonic-runtime";
import type {
  BackendKind,
  WorkerCommand,
  WorkerEvent,
} from "@/lib/tts/supertonic-types";

const runtime = new SupertonicRuntime();
let activeBackend: BackendKind | null = null;
let commandQueue = Promise.resolve();

function emit(event: WorkerEvent): void {
  self.postMessage(event);
}

async function ensureInitialized(): Promise<BackendKind> {
  if (!activeBackend) {
    activeBackend = (
      await runtime.initialize((message) => {
        emit({ type: "status", status: "loading", message });
      })
    ).backend;
  }

  return activeBackend;
}

self.onmessage = (message: MessageEvent<WorkerCommand>) => {
  commandQueue = commandQueue
    .then(async () => {
      const command = message.data;

      if (command.type === "init") {
        emit({ type: "status", status: "loading", message: "Initializing runtime" });
        activeBackend = (
          await runtime.initialize((message) => {
            emit({ type: "status", status: "loading", message });
          })
        ).backend;
        await runtime.loadVoice(DEFAULT_VOICE_ID);
        emit({ type: "ready", backend: activeBackend, voiceId: DEFAULT_VOICE_ID });
        return;
      }

      if (command.type === "loadVoice") {
        emit({ type: "status", status: "loading", message: "Loading voice preset" });
        const backend = await ensureInitialized();
        await runtime.loadVoice(command.voiceId);
        emit({ type: "ready", backend, voiceId: command.voiceId });
        return;
      }

      if (command.type === "generate") {
        emit({ type: "status", status: "generating", message: "Generating audio" });
        await ensureInitialized();
        const result = await runtime.generate(
          command.payload,
          (step, total, progressMessage) => {
            emit({ type: "progress", step, total, message: progressMessage });
          },
        );

        emit({
          type: "success",
          wavBuffer: result.wavBuffer,
          metrics: result.metrics,
          voiceId: command.payload.voiceId,
        });
      }
    })
    .catch((error) => {
      emit({
        type: "error",
        message: error instanceof Error ? error.message : "Unknown worker error",
      });
    });
};
