using SkaiDesktop.Core.Models;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    private static bool IsReservedSupportConversation(ChatSession session) =>
        string.Equals(session.PersonaId, LocalSupportPersonaId, StringComparison.Ordinal)
        || (session.PersonaIds?.Contains(LocalSupportPersonaId, StringComparer.Ordinal) ?? false);

    private static bool IsReservedSupportPersona(SavedPersona persona) =>
        string.Equals(persona.Id, LocalSupportPersonaId, StringComparison.Ordinal);

    private static void RejectReservedSupportPersistence(string operation) =>
        throw new InvalidOperationException($"{operation} cannot persist the built-in local Support persona. Support chats are transient and stay out of ordinary history, exports, and backups.");

    private static void EnsureNoReservedSupportBackupRecords(WorkspaceBackupPayload payload)
    {
        if (payload.Conversations?.Any(IsReservedSupportConversation) == true
            || payload.Personas?.Any(IsReservedSupportPersona) == true
            || payload.Settings?.SavedPersonas?.Any(IsReservedSupportPersona) == true)
            RejectReservedSupportPersistence("Workspace restore");
    }
}
