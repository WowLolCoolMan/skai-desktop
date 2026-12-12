namespace SkaiDesktop.Core.Infrastructure;

/// <summary>Classification for an explicitly saved local support note.</summary>
public enum SupportPersonaNoteKind
{
    Fact,
    TentativeInference,
}

/// <summary>Minimal record shape for the future encrypted support-notes backend.</summary>
public sealed record SupportPersonaNote(string Id, SupportPersonaNoteKind Kind, string Content, DateTimeOffset UpdatedAtUtc);

public sealed record SupportPersonaNotesStatus(bool Available, bool EncryptedAtRest, string Backend, string Reason);

/// <summary>
/// Storage boundary for sensitive Support Persona notes. Implementations must use
/// an encrypted SQLite/SQLCipher database and an OS-managed key; ordinary SQLite,
/// JSON, localStorage, plaintext vectors, and passphrase-in-app fallbacks are not
/// valid implementations of this contract.
/// An implementation must verify restart, locked-key behavior, and deletion
/// from both the notes store and any local retrieval index before activation.
/// </summary>
public interface ISupportPersonaNotesStore
{
    bool IsAvailable { get; }
    bool HasOsManagedKey { get; }
    SupportPersonaNotesStatus Status { get; }
    Task<IReadOnlyList<SupportPersonaNote>> ListAsync(CancellationToken cancellationToken = default);
    Task<SupportPersonaNote> SaveAsync(SupportPersonaNote note, CancellationToken cancellationToken = default);
    Task<SupportPersonaNote> UpdateAsync(SupportPersonaNote note, CancellationToken cancellationToken = default);
    Task RemoveAsync(string noteId, CancellationToken cancellationToken = default);
    Task ClearAsync(CancellationToken cancellationToken = default);
}

/// <summary>
/// Safe default until a reviewed SQLCipher provider is packaged for every target.
/// It never creates a file, asks for plaintext, or silently falls back to JSON.
/// </summary>
public sealed class UnavailableSupportPersonaNotesStore : ISupportPersonaNotesStore
{
    public const string UnavailableReason = "Encrypted Support notes are unavailable: this build has no packaged SQLCipher provider and no OS-managed notes key. Notes remain transient until an encrypted backend is installed.";
    public bool IsAvailable => false;
    public bool HasOsManagedKey => false;
    public SupportPersonaNotesStatus Status => new(false, false, "none", UnavailableReason);

    public Task<IReadOnlyList<SupportPersonaNote>> ListAsync(CancellationToken cancellationToken = default) => Fail<IReadOnlyList<SupportPersonaNote>>();
    public Task<SupportPersonaNote> SaveAsync(SupportPersonaNote note, CancellationToken cancellationToken = default) => Fail<SupportPersonaNote>();
    public Task<SupportPersonaNote> UpdateAsync(SupportPersonaNote note, CancellationToken cancellationToken = default) => Fail<SupportPersonaNote>();
    public Task RemoveAsync(string noteId, CancellationToken cancellationToken = default) => Fail();
    public Task ClearAsync(CancellationToken cancellationToken = default) => Fail();

    private static Task Fail() => Task.FromException(new PlatformNotSupportedException(UnavailableReason));
    private static Task<T> Fail<T>() => Task.FromException<T>(new PlatformNotSupportedException(UnavailableReason));
}
