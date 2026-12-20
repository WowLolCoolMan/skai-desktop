/* OpenCode: packages/ui/src/navigation/segmented-control/machine.ts at e974169ac51b75a6bfd36e42bc00ec1e42e57fb8
MIT License

Copyright (c) 2025 opencode

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
export type IndicatorBox = {
  readonly x: number
  readonly width: number
}

/**
 * The pill behind the selected segment. It is `placed` only while the selected segment has a measurable box, so a
 * selection that changes while the control is hidden (`display: none`) jumps to its segment once it shows instead
 * of springing from the previous segment's stale position.
 */
export type SegmentedIndicatorState =
  | { readonly status: "hidden" }
  | { readonly status: "placed"; readonly value: string; readonly box: IndicatorBox }
  | { readonly status: "disposed" }

export type SegmentedIndicatorEvent =
  | {
      readonly type: "measured"
      readonly value: string | null
      readonly box: IndicatorBox | null
      readonly reducedMotion: boolean
    }
  | { readonly type: "disposed" }

export type SegmentedIndicatorEffect =
  | { readonly type: "jump"; readonly box: IndicatorBox }
  | { readonly type: "animate"; readonly box: IndicatorBox }
  | { readonly type: "stop" }

export type SegmentedIndicatorTransition = {
  readonly state: SegmentedIndicatorState
  readonly effect: SegmentedIndicatorEffect | null
}

export const HIDDEN_INDICATOR: SegmentedIndicatorState = Object.freeze({ status: "hidden" })

const DISPOSED_INDICATOR: SegmentedIndicatorState = Object.freeze({ status: "disposed" })

const STOP: SegmentedIndicatorEffect = Object.freeze({ type: "stop" })

export function transitionSegmentedIndicator(
  state: SegmentedIndicatorState,
  event: SegmentedIndicatorEvent,
): SegmentedIndicatorTransition {
  if (state.status === "disposed") return { state, effect: null }

  if (event.type === "disposed") {
    return { state: DISPOSED_INDICATOR, effect: state.status === "placed" ? STOP : null }
  }

  if (event.value === null || event.box === null || event.box.width <= 0) {
    if (state.status === "hidden") return { state, effect: null }

    return { state: HIDDEN_INDICATOR, effect: STOP }
  }

  const next = { status: "placed", value: event.value, box: event.box } as const

  if (state.status === "hidden") return { state: next, effect: { type: "jump", box: event.box } }

  if (state.value === event.value) {
    if (state.box.x === event.box.x && state.box.width === event.box.width) return { state, effect: null }

    return { state: next, effect: { type: "jump", box: event.box } }
  }

  return { state: next, effect: { type: event.reducedMotion ? "jump" : "animate", box: event.box } }
}

export function selectIndicatorReady(state: SegmentedIndicatorState) {
  return state.status === "placed"
}
