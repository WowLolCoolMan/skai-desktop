/** Navigation only. Origin, call epoch and utterance number come from the capture
 * owner, never from speech text, model output, a tool call, or a caller-supplied prompt.
 */
const GUIDE_PHRASE = /^use[ \t]+skaifall(?:[.!?])?$/i;
export function createCompanionGuideIntent() {
  let active = null;
  let generation = 0;
  return {
    begin(callEpoch) {
      if (active || typeof callEpoch !== "string" || !callEpoch || callEpoch.length > 128)
        throw new Error("The Companion conversation has no new trusted call identity.");
      let current = { stamp: ++generation, callEpoch, lastFinal: -1, open: false };
      active = current;
      return {
        consume(event) {
          if (active !== current || event?.callEpoch !== current.callEpoch
              || event?.origin !== "user-local-capture" || event?.final !== true
              || !Number.isSafeInteger(event.utteranceId) || event.utteranceId <= current.lastFinal)
            return { consumed: false };
          current.lastFinal = event.utteranceId;
          if (typeof event.text !== "string" || event.text.length > 32 ||
              !GUIDE_PHRASE.test(event.text.trim())) return { consumed: false };
          if (current.open) return { consumed: true }; // No duplicate navigation or chat reply.
          current.open = true;
          return {
            consumed: true,
            observation: Object.freeze({
              type: "open-companion-guide",
              callEpoch: current.callEpoch,
              utteranceId: event.utteranceId,
              key: `${current.stamp}:${event.utteranceId}`,
            }),
          };
        },
        guideDismissed() {
          if (active === current) current.open = false;
        },
        end() {
          if (active === current) active = null;
        },
      };
    },
  };
}
