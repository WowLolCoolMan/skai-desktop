export type LocalSampleState = { status: "idle" | "checking" | "playing" | "finished" | "stopped" | "blocked"; detail: string };

type SampleAudio = {
  play(): Promise<void>;
  pause(): void;
  addEventListener(event: "ended" | "error", handler: () => void, options: { once: true }): void;
};

export function createLocalSampleController(deps: {
  load: (signal: AbortSignal) => Promise<string | null>;
  audio: (data: string) => SampleAudio;
  report: (sample: LocalSampleState) => void;
  clock: () => number;
}) {
  let active: { audio?: SampleAudio; cancel: AbortController } | null = null;
  const stop = (notify = true) => {
    const previous = active;
    active = null; // Any synchronously emitted events already belong to an ended sample.
    previous?.cancel.abort();
    previous?.audio?.pause();
    if (notify && previous) deps.report({ status: "stopped", detail: "Sample stopped. A late response will not play." });
  };

  return {
    stop,
    async start() {
      if (active) return;
      const operation: { audio?: SampleAudio; cancel: AbortController } = { cancel: new AbortController() };
      active = operation;
      const startTime = deps.clock();
      const settle = (status: "finished" | "blocked", detail: string) => {
        if (active !== operation) return;
        stop(false);
        deps.report({ status, detail });
      };
      deps.report({ status: "checking", detail: "Requesting one local Kokoro WAV. No fallback." });
      try {
        const dataUrl = await deps.load(operation.cancel.signal);
        if (active !== operation) return;
        if (!dataUrl) return settle("blocked", "The Host did not return exact Kokoro WAV audio. No alternate voice played.");
        const audio = deps.audio(dataUrl);
        operation.audio = audio;
        audio.addEventListener("ended", () => settle("finished", "Sample finished. Confirm you heard it; this is not a call test."), { once: true });
        audio.addEventListener("error", () => settle("blocked", "The local WAV could not play in this window."), { once: true });
        await audio.play();
        if (active !== operation) return;
        deps.report({ status: "playing", detail: `Browser started the local sample after ${Math.round(deps.clock() - startTime)} ms. Confirm you hear it.` });
      } catch {
        settle("blocked", "The local Kokoro sample could not start. No alternate voice played.");
      }
    },
  };
}
