using System.Security.Cryptography;
using System.Text.RegularExpressions;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Infrastructure;

public static partial class ChatArtifactPolicy
{
    public const int MaxArtifactBytes = 250_000;
    private const int MaxArtifactsPerMessage = 4;

    public static void Validate(IReadOnlyCollection<ChatArtifact?>? artifacts)
    {
        if (artifacts is null) return;
        if (artifacts.Count > MaxArtifactsPerMessage) throw new InvalidDataException("A message contains too many generated files.");
        foreach (var artifact in artifacts)
        {
            if (artifact is null || string.IsNullOrWhiteSpace(artifact.FileName) || string.IsNullOrWhiteSpace(artifact.MediaType)
                || string.IsNullOrWhiteSpace(artifact.ContentBase64) || string.IsNullOrWhiteSpace(artifact.Sha256)
                || artifact.Kind != "download" || artifact.MediaType != "model/obj" || !ObjFileName().IsMatch(artifact.FileName))
                throw new InvalidDataException("The generated file metadata is not supported.");
            if (artifact.SizeBytes is < 1 or > MaxArtifactBytes || artifact.ContentBase64.Length > ((MaxArtifactBytes + 2) / 3 * 4))
                throw new InvalidDataException("The generated file exceeds the local size limit.");
            byte[] bytes;
            try { bytes = Convert.FromBase64String(artifact.ContentBase64); }
            catch (FormatException exception) { throw new InvalidDataException("The generated file encoding is invalid.", exception); }
            if (bytes.Length != artifact.SizeBytes || !Sha256().IsMatch(artifact.Sha256))
                throw new InvalidDataException("The generated file size or checksum is invalid.");
            var actual = Convert.ToHexStringLower(SHA256.HashData(bytes));
            if (!CryptographicOperations.FixedTimeEquals(Convert.FromHexString(actual), Convert.FromHexString(artifact.Sha256)))
                throw new InvalidDataException("The generated file checksum does not match its contents.");
        }
    }

    [GeneratedRegex("^[A-Za-z0-9][A-Za-z0-9._-]{0,119}\\.obj$", RegexOptions.CultureInvariant)]
    private static partial Regex ObjFileName();

    [GeneratedRegex("^[a-f0-9]{64}$", RegexOptions.CultureInvariant)]
    private static partial Regex Sha256();
}
