import source from "./builtInSkillCandidates.json";
import workflows from "./builtInSkillWorkflows.json";

export const builtInSkillTiers = ["Offline text", "Local tools", "Online opt-in"] as const;
export type BuiltInSkillTier = typeof builtInSkillTiers[number];
export type BuiltInSkill = Readonly<{
  name: string;
  why: string;
  tier: BuiltInSkillTier;
  url: string;
  repo: string;
  revision: string;
}>;

const tiers: readonly string[] = builtInSkillTiers;
const pinnedGithub = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/([a-f0-9]{40})\/[\w.\/-]+\/SKILL\.md$/;
const seen = new Set<string>();

export const builtInSkills: readonly BuiltInSkill[] = Object.freeze(source.rows.map((row) => {
  const provenance = pinnedGithub.exec(row.url);
  if (!provenance || !/^[a-z0-9][a-z0-9-]*$/.test(row.name) || !tiers.includes(row.tier) || !row.why.trim() || seen.has(row.name) ||
      ("repo" in row && row.repo !== provenance[1]) || (row.tier === "Offline text" && !Object.hasOwn(workflows, row.name))) {
    throw new Error("Invalid built-in skills catalog entry");
  }
  seen.add(row.name);
  return Object.freeze({ name: row.name, why: row.why, tier: row.tier as BuiltInSkillTier, url: row.url, repo: provenance[1], revision: provenance[2] });
}));

export function findBuiltInSkills(query: string, tier: BuiltInSkillTier | "All"): readonly BuiltInSkill[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return builtInSkills.filter((skill) =>
    (tier === "All" || tier === skill.tier) &&
    terms.every((term) => `${skill.name.replaceAll("-", " ")} ${skill.name} ${skill.why} ${skill.repo} ${skill.tier}`.toLowerCase().includes(term))
  );
}

export function builtInSkillDraft(skill: BuiltInSkill): string | null {
  if (skill.tier !== "Offline text" || !Object.hasOwn(workflows, skill.name)) return null;
  return `Workflow preview: ${skill.name}\n\n${workflows[skill.name as keyof typeof workflows]}\n\nUse only information the user provides in this conversation. If something is missing, state the assumption or ask. Do not use tools, access files or the network, or take actions on the user's behalf. Return a draft for review.`;
}
