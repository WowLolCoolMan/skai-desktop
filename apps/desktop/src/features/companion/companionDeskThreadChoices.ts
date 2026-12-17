export type CompanionThreadChoice = Readonly<{ id: string; title: string }>;
type ThreadMetadata = Readonly<{
  id: string; title: string; projectId?: string | null; archived: boolean;
  personaId?: string | null; personaName?: string | null; personaSourceMode?: string | null;
  personaIds?: readonly string[]; isPersonaGroup?: boolean;
}>;

function validId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 200 && value.trim() === value && value.length > 0;
}

/** A title-only projection of the already-loaded catalog. Never read message bodies. */
export function companionProjectThreads(rows: readonly ThreadMetadata[], projectId: string, grantedProjectIds: readonly string[]): CompanionThreadChoice[] {
  if (!validId(projectId) || !Array.isArray(grantedProjectIds) || !grantedProjectIds.includes(projectId)) return [];
  return rows.flatMap((row) => {
    if (!row || row.projectId !== projectId || row.archived !== false || row.personaId || row.personaName
      || row.personaSourceMode || row.personaIds?.length || row.isPersonaGroup || !validId(row.id)) return [];
    return [{ id: row.id, title: typeof row.title === "string" && row.title.trim() ? row.title.trim().slice(0, 120) : "Untitled project thread" }];
  });
}
