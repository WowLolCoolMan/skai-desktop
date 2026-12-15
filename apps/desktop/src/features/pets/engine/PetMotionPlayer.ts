export type PetMotionClip = { url: string; frames: number; playbackRate: number; loop: boolean };
type DecodedFrame = VideoFrame & { duration?: number };
type Decoder = {
  decode: (options: { frameIndex: number; completeFramesOnly: boolean }) => Promise<{ image: DecodedFrame; complete: boolean }>;
  close: () => void;
};

function supportsDecoder(): boolean {
  return typeof (globalThis as unknown as { ImageDecoder?: unknown }).ImageDecoder === "function";
}

export class PetMotionPlayer {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private decoder: Decoder | undefined;
  private frameId: number | undefined;
  private decodePending = false;
  private playbackEpoch = 0;
  private frameIndex = 0;
  private nextDue = 0;
  private lastFrame: DecodedFrame | undefined;
  private paused = false;
  private failed = false;
  private disposed = false;
  private onError: () => void;

  constructor(canvas: HTMLCanvasElement, onError: () => void) {
    this.canvas = canvas;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Pet motion canvas is unavailable.");
    this.context = context;
    this.onError = onError;
  }

  play(clip: PetMotionClip, playbackKey: string | number, pixelWidth: number, pixelHeight: number): void {
    this.canvas.dataset.playbackKey = String(playbackKey);
    this.canvas.width = Math.max(1, Math.round(pixelWidth));
    this.canvas.height = Math.max(1, Math.round(pixelHeight));
    if (!supportsDecoder()) { this.fail(); return; }
    void fetch(clip.url)
      .then((response) => response.arrayBuffer())
      .then((data) => {
        if (this.disposed || this.failed) return;
        const DecoderCtor = (globalThis as unknown as { ImageDecoder: new (options: { data: ArrayBuffer; type: string; preferAnimation: boolean }) => Decoder }).ImageDecoder;
        this.decoder = new DecoderCtor({ data, type: "image/webp", preferAnimation: true });
        this.schedule(clip);
      })
      .catch(() => this.fail());
    this.clip = clip;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused || this.disposed || this.failed) return;
    this.paused = paused;
    if (paused) {
      this.playbackEpoch += 1;
      if (this.frameId !== undefined) cancelAnimationFrame(this.frameId);
      this.frameId = undefined;
    } else if (this.clip) this.schedule(this.clip);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frameId !== undefined) cancelAnimationFrame(this.frameId);
    this.frameId = undefined;
    this.decoder?.close();
    this.decoder = undefined;
    this.lastFrame?.close();
    this.lastFrame = undefined;
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private clip: PetMotionClip | undefined;

  private schedule(clip: PetMotionClip): void {
    if (this.disposed || this.failed || this.paused || !this.decoder || this.frameId !== undefined || this.decodePending || (!clip.loop && this.frameIndex >= clip.frames)) return;
    this.frameId = requestAnimationFrame((timestamp) => this.tick(clip, timestamp));
  }

  private tick(clip: PetMotionClip, timestamp: number): void {
    this.frameId = undefined;
    if (this.disposed || this.failed || this.paused || !this.decoder || this.decodePending) return;
    if (!clip.loop && this.frameIndex >= clip.frames) return;
    if (timestamp < this.nextDue) { this.schedule(clip); return; }
    this.decodePending = true;
    const requestedFrame = this.frameIndex;
    const requestedEpoch = this.playbackEpoch;
    void this.decoder.decode({ frameIndex: requestedFrame, completeFramesOnly: true }).then((result) => {
      this.decodePending = false;
      if (this.disposed || this.failed || this.paused || requestedEpoch !== this.playbackEpoch) {
        result.image.close();
        this.schedule(clip);
        return;
      }
      this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.context.imageSmoothingEnabled = true;
      this.context.drawImage(result.image, 0, 0, this.canvas.width, this.canvas.height);
      this.canvas.dataset.frame = String(this.frameIndex);
      this.lastFrame?.close();
      this.lastFrame = result.image;
      const nativeDuration = Number(result.image.duration ?? 0) / 1000;
      this.nextDue = timestamp + Math.max(16, (nativeDuration || 1000 / 12) / Math.max(.1, clip.playbackRate));
      this.frameIndex += 1;
      if (this.frameIndex >= clip.frames) {
        if (!clip.loop) return;
        this.frameIndex = 0;
      }
      this.schedule(clip);
    }).catch(() => {
      this.decodePending = false;
      this.fail();
    });
  }

  private fail(): void {
    if (this.disposed || this.failed) return;
    this.failed = true;
    if (this.frameId !== undefined) cancelAnimationFrame(this.frameId);
    this.frameId = undefined;
    this.decoder?.close();
    this.decoder = undefined;
    this.lastFrame?.close();
    this.lastFrame = undefined;
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.onError();
  }
}
