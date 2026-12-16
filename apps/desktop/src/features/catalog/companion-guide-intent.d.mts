export type PreviewCallIntent = {
  consume(event: { callEpoch: string; origin: string; final: boolean; text: string; utteranceId: number }): { consumed: boolean; observation?: { key: string } };
  guideDismissed(): void;
  end(): void;
};
export function createCompanionGuideIntent(): { begin(epoch: string): PreviewCallIntent };
