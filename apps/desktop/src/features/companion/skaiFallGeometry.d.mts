export type SkaiFallPixelRect = Readonly<{ x: number; y: number; width: number; height: number }>;

/** Inert geometry supplied by the active guide's already-scoped view. */
export type SkaiFallFrameSnapshot = Readonly<{
  sessionId: string;
  targetId: string;
  revision: number;
  windowPixels: SkaiFallPixelRect;
  display: Readonly<{ id: string; bounds: SkaiFallPixelRect; scale: number }>;
}>;

export type SkaiFallMarkerResult =
  | { ok: true; point: { x: number; y: number }; viewport: { width: number; height: number } }
  | { ok: false; reason: "invalid-snapshot" | "stale-target" | "outside-display" | "invalid-point" };

/** Produces window-local logical drawing coordinates only. No OS side effects. */
export function mapSkaiFallMarker(options: {
  source: SkaiFallFrameSnapshot;
  current: SkaiFallFrameSnapshot;
  point: Readonly<{ x: number; y: number }>;
}): SkaiFallMarkerResult;
