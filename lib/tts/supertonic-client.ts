import type {
  WorkerCommand,
  WorkerEvent,
} from "@/lib/tts/supertonic-types";

export type WorkerListeners = {
  onEvent: (event: WorkerEvent) => void;
};

export class SupertonicClient {
  private worker: Worker | null = null;

  constructor(private readonly listeners: WorkerListeners) {}

  start(): void {
    if (this.worker) {
      return;
    }

    this.worker = new Worker(new URL("../../workers/tts-worker.ts", import.meta.url), {
      type: "module",
    });

    this.worker.onmessage = (message: MessageEvent<WorkerEvent>) => {
      this.listeners.onEvent(message.data);
    };

    this.worker.onerror = (event) => {
      this.listeners.onEvent({
        type: "error",
        message: event.message || "Worker runtime error",
      });
    };

    this.worker.onmessageerror = () => {
      this.listeners.onEvent({
        type: "error",
        message: "Worker message could not be deserialized",
      });
    };
  }

  send(command: WorkerCommand): void {
    if (!this.worker) {
      throw new Error("Worker has not been started");
    }

    this.worker.postMessage(command);
  }

  dispose(): void {
    if (!this.worker) {
      return;
    }

    this.worker.terminate();
    this.worker = null;
  }
}
