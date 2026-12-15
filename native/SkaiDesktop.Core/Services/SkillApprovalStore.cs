using System.Text.Json;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Services;

/// <summary>Fixture-backed, versioned approval storage. Production installer integration is intentionally separate.</summary>
public sealed class SkillApprovalStore
{
    private const int CurrentVersion = 1;
    private const int MaxSerializedCharacters = 256 * 1024;
    private const int MaxPermissions = 32;
    private const int MaxFieldCharacters = 512;
    private const int MaxNotesCharacters = 4_000;
    private readonly string _path;

    public SkillApprovalStore(string path) => _path = Path.GetFullPath(path);

    public void Save(SkillApprovalRecord approval)
    {
        ValidateRecord(approval);
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var envelope = new ApprovalEnvelope(CurrentVersion, [approval]);
        File.WriteAllText(_path, JsonSerializer.Serialize(envelope, new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }));
    }

    public SkillApprovalRecord? Load(string skillId)
    {
        if (!File.Exists(_path)) return null;
        try
        {
            var json = File.ReadAllText(_path);
            if (json.Length > MaxSerializedCharacters) throw new InvalidDataException("The skill approval record exceeds the bounded size limit.");
            var envelope = JsonSerializer.Deserialize<ApprovalEnvelope>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            if (envelope?.Version != CurrentVersion || envelope.Records is null) throw new InvalidDataException("The skill approval record version is unsupported.");
            if (envelope.Records.Count > 64) throw new InvalidDataException("The skill approval record contains too many entries.");
            foreach (var record in envelope.Records) ValidateRecord(record);
            return envelope.Records.SingleOrDefault(item => item.SkillId.Equals(skillId, StringComparison.Ordinal));
        }
        catch (JsonException error) { throw new InvalidDataException("The skill approval record is not valid JSON. The original file was left untouched.", error); }
    }

    private static void ValidateRecord(SkillApprovalRecord record)
    {
        if (record is null || string.IsNullOrWhiteSpace(record.SkillId) || record.SkillId.Length > MaxFieldCharacters || record.SkillId.Any(char.IsControl)
            || string.IsNullOrWhiteSpace(record.PackageSha256) || record.PackageSha256.Length != 64 || record.PackageSha256.Any(ch => !Uri.IsHexDigit(ch))
            || string.IsNullOrWhiteSpace(record.SourceRef) || record.SourceRef.Length > MaxFieldCharacters || record.SourceRef.Any(char.IsControl)
            || string.IsNullOrWhiteSpace(record.Reviewer) || record.Reviewer.Length > MaxFieldCharacters || record.Reviewer.Any(char.IsControl)
            || record.Decision is not ("approved" or "denied") || record.Notes?.Length > MaxNotesCharacters || record.Notes?.Any(char.IsControl) == true
            || record.AllowedPermissions is null || record.AllowedPermissions.Count > MaxPermissions
            || record.AllowedPermissions.Any(permission => string.IsNullOrWhiteSpace(permission) || permission.Length > MaxFieldCharacters || permission.Any(char.IsControl))
            || !IsValidSourceRef(record.SourceRef) || record.ReviewedAtUtc == default || record.ReviewedAtUtc > DateTimeOffset.UtcNow.AddMinutes(5))
            throw new InvalidDataException("The skill approval record contains incomplete or oversized entries.");
    }

    private static bool IsValidSourceRef(string value)
    {
        try { return SkillSourceReference.Validate(value) == value; }
        catch (ArgumentException) { return false; }
    }

    private sealed record ApprovalEnvelope(int Version, IReadOnlyList<SkillApprovalRecord> Records);
}
