import { useEffect, useRef, type CanvasHTMLAttributes, type CSSProperties } from "react";
import { PetMotionPlayer, type PetMotionClip } from "./PetMotionPlayer";

type Props = Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "width" | "height"> & {
  clip: PetMotionClip;
  playbackKey: string | number;
  paused: boolean;
  pixelWidth: number;
  pixelHeight: number;
  className: string;
  style?: CSSProperties;
  label: string;
  onError?: () => void;
};

export function PetMotionCanvas({ clip, playbackKey, paused, pixelWidth, pixelHeight, className, style, label, onError, ...canvasProps }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<PetMotionPlayer | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const player = new PetMotionPlayer(canvas, () => onError?.());
    playerRef.current = player;
    player.play(clip, playbackKey, pixelWidth, pixelHeight);
    player.setPaused(paused);
    return () => {
      player.dispose();
      if (playerRef.current === player) playerRef.current = null;
    };
  }, [clip.url, clip.frames, clip.playbackRate, clip.loop, playbackKey, pixelWidth, pixelHeight]);

  useEffect(() => { playerRef.current?.setPaused(paused); }, [paused]);
  return <canvas {...canvasProps} ref={canvasRef} className={className} style={style} role="img" aria-label={label} />;
}
