import { describe, expect, it } from "vitest";
import { forgetReflection, updateReflection, validateReflectionText, type SupportReflection } from "./supportReflectionModel";

const seed: SupportReflection[] = [
  { id: "obs", kind: "observation", text: "The backup failed after sleep.", createdAtUtc: "2026-12-05T12:00:00.000Z" },
  { id: "reaction", kind: "reported-reaction", text: "You reported feeling frustrated.", createdAtUtc: "2026-12-05T12:00:01.000Z" },
  { id: "tentative", kind: "tentative-interpretation", text: "You may prefer step-by-step recovery instructions.", createdAtUtc: "2026-12-05T12:00:02.000Z" },
];

describe("support reflection model", () => {
  it("keeps observations, reactions, and tentative interpretations distinct", () => {
    expect(seed.map((event) => event.kind)).toEqual(["observation", "reported-reaction", "tentative-interpretation"]);
  });

  it("rejects diagnosis-shaped tentative text", () => {
    expect(validateReflectionText("tentative-interpretation", "This is a diagnosis.")).toContain("diagnosis");
    expect(validateReflectionText("tentative-interpretation", "You may prefer a checklist.")).toBeNull();
  });

  it("corrects one row while retaining its original timestamp", () => {
    const result = updateReflection(seed, "tentative", "tentative-interpretation", "You may prefer a short checklist.", "2026-12-05T12:01:00.000Z");
    expect(result.error).toBeUndefined();
    expect(result.events.find((event) => event.id === "tentative")).toMatchObject({ text: "You may prefer a short checklist.", createdAtUtc: "2026-12-05T12:00:02.000Z", editedAtUtc: "2026-12-05T12:01:00.000Z" });
  });

  it("forgets only the explicitly confirmed row", () => {
    expect(forgetReflection(seed, "reaction").map((event) => event.id)).toEqual(["obs", "tentative"]);
  });
});

