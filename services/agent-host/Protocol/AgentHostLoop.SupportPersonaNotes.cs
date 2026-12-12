using SkaiDesktop.Core.Infrastructure;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    private static ISupportPersonaNotesStore CreateSupportPersonaNotesStore() => new UnavailableSupportPersonaNotesStore();

    private static AgentResponse SupportPersonaNotesStatus(AgentRequest request)
    {
        var store = CreateSupportPersonaNotesStore();
        var status = store.Status;
        var hasOsManagedKey = store.HasOsManagedKey;
        return new(ProtocolVersion, request.Id, true, new
        {
            available = CanUseSupportNotes(store, status, hasOsManagedKey),
            encrypted = status.EncryptedAtRest,
            hasOsManagedKey,
            backend = status.Backend,
            reason = status.Reason,
            localOnly = true,
        });
    }

    private static AgentResponse ListSupportPersonaNotes(AgentRequest request)
    {
        EnsureSupportPersonaScope(request);
        var store = CreateSupportPersonaNotesStore();
        EnsureSupportNotesAvailable(store);
        var notes = store.ListAsync().GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, notes);
    }

    private static AgentResponse SaveSupportPersonaNote(AgentRequest request)
    {
        EnsureSupportPersonaScope(request);
        var store = CreateSupportPersonaNotesStore();
        EnsureSupportNotesAvailable(store);
        var id = OptionalBoundedValue(OptionalString(request, "id"), 128) ?? Guid.NewGuid().ToString("N");
        var kind = RequiredBoundedString(request, "kind", 32).ToLowerInvariant() switch
        {
            "fact" => SupportPersonaNoteKind.Fact,
            "tentative-inference" => SupportPersonaNoteKind.TentativeInference,
            _ => throw new InvalidOperationException("Support note kind must be fact or tentative-inference."),
        };
        var content = RequiredBoundedString(request, "content", 8_000);
        var note = store.SaveAsync(new SupportPersonaNote(id, kind, content, DateTimeOffset.UtcNow)).GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, note);
    }

    private static AgentResponse UpdateSupportPersonaNote(AgentRequest request)
    {
        EnsureSupportPersonaScope(request);
        var store = CreateSupportPersonaNotesStore();
        EnsureSupportNotesAvailable(store);
        var id = RequiredBoundedString(request, "id", 128);
        var kind = RequiredBoundedString(request, "kind", 32).ToLowerInvariant() switch
        {
            "fact" => SupportPersonaNoteKind.Fact,
            "tentative-inference" => SupportPersonaNoteKind.TentativeInference,
            _ => throw new InvalidOperationException("Support note kind must be fact or tentative-inference."),
        };
        var content = RequiredBoundedString(request, "content", 8_000);
        var note = store.UpdateAsync(new SupportPersonaNote(id, kind, content, DateTimeOffset.UtcNow)).GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, note);
    }

    private static AgentResponse RemoveSupportPersonaNote(AgentRequest request)
    {
        EnsureSupportPersonaScope(request);
        var store = CreateSupportPersonaNotesStore();
        EnsureSupportNotesAvailable(store);
        store.RemoveAsync(RequiredBoundedString(request, "id", 128)).GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, new { removed = true });
    }

    private static AgentResponse ClearSupportPersonaNotes(AgentRequest request)
    {
        EnsureSupportPersonaScope(request);
        var store = CreateSupportPersonaNotesStore();
        EnsureSupportNotesAvailable(store);
        store.ClearAsync().GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, new { cleared = true });
    }

    private static void EnsureSupportPersonaScope(AgentRequest request)
    {
        var personaId = RequiredBoundedString(request, "personaId", 128);
        if (!string.Equals(personaId, LocalSupportPersonaId, StringComparison.Ordinal))
            throw new InvalidOperationException("Support notes are scoped only to Skai Support.");
    }

    private static void EnsureSupportNotesAvailable(ISupportPersonaNotesStore store)
    {
        var status = store.Status;
        if (!CanUseSupportNotes(store, status, store.HasOsManagedKey))
            throw new PlatformNotSupportedException("Saved Support reflections require an encrypted notes store and a device-protected key.");
    }

    private static bool CanUseSupportNotes(ISupportPersonaNotesStore store, SupportPersonaNotesStatus status, bool hasOsManagedKey) =>
        store.IsAvailable && status.Available && status.EncryptedAtRest && hasOsManagedKey;
}
