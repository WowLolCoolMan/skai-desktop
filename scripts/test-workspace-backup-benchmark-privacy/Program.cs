using System.Security.Cryptography;
using System.Text.Json;
using System.Text;
using SkaiDesktop.AgentHost.Protocol;
using SkaiDesktop.Core.Models;

var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
var stamp = new DateTimeOffset(2026, 12, 16, 8, 19, 0, TimeSpan.Zero);
const string donorEndpoint = "http://127.0.0.1:19201/fixture-donor";
const string recipientEndpoint = "http://127.0.0.1:19202/fixture-recipient";
const string donorTag = "fixture-donor-benchmark-only";
const string propertySentinel = "sk-fictional-token-for-unit-test";
const string actualValueSentinel = "sk-another-fictional-value";
const string passphrase = "synthetic-passphrase-only";
var donorKey = LocalModelPerformance.Key(donorEndpoint, donorTag + "-password=" + propertySentinel);
var recipientKey = LocalModelPerformance.Key(recipientEndpoint, "fixture-Receiver");
var recipientLowerKey = LocalModelPerformance.Key(recipientEndpoint, "fixture-receiver");
var donorSample = new LocalModelPerformance(49, 21, 450, stamp, 42);
var receiverSample = new LocalModelPerformance(3, 32, 543, stamp, 99);
var donor = new AppSettings { Endpoint = donorEndpoint, InterfaceDensity = "compact", Model = "fixture-portable-model",
    LocalModelPerformance = new(StringComparer.Ordinal) { [donorKey] = donorSample } };
var receiver = new AppSettings { Endpoint = recipientEndpoint, InterfaceDensity = "comfortable",
    LocalModelPerformance = new(StringComparer.Ordinal) { [recipientKey] = receiverSample, [recipientLowerKey] = donorSample } };
var messages = new List<ChatSession> { new() { Id = "synthetic-chat", Title = "Synthetic chat",
    Messages = [new("user", "ordinary text " + actualValueSentinel)] } };

var failed = false;
void Check(bool passed, string name)
{
    if (!passed) failed = true;
    Console.WriteLine((passed ? "PASS " : "FAIL ") + name);
}

bool Rejected(Action action)
{
    try { action(); return false; }
    catch (InvalidDataException) { return true; }
}

bool HasNoDonorBenchmark(JsonElement node) => node.ValueKind switch
{
    JsonValueKind.Object => node.EnumerateObject().All(item =>
        !item.Name.Contains(donorTag, StringComparison.Ordinal) &&
        !item.Name.Contains(propertySentinel, StringComparison.Ordinal) && HasNoDonorBenchmark(item.Value)),
    JsonValueKind.Array => node.EnumerateArray().All(HasNoDonorBenchmark),
    JsonValueKind.String => !node.GetString()!.Contains(donorTag, StringComparison.Ordinal) &&
        !node.GetString()!.Contains(propertySentinel, StringComparison.Ordinal),
    _ => true
};

var portable = WorkspaceBackupArchive.MakePortableSettings(donor, false, json);
Check(portable.Endpoint != donorEndpoint && portable.InterfaceDensity == "compact" && portable.Model == donor.Model,
    "export scrubs connection details but keeps portable preferences");
Check(portable.LocalModelPerformance.Count == 0 && donor.LocalModelPerformance[donorKey] == donorSample,
    "portable clone drops history without mutating source");
var plain = WorkspaceBackupArchive.Create(new(messages, portable), null, json, out var encrypted, out var redactions);
var clearEnvelope = JsonSerializer.Deserialize<WorkspaceBackupEnvelope>(plain, json)!;
using var clear = JsonDocument.Parse(Convert.FromBase64String(clearEnvelope.Data));
Check(!encrypted && HasNoDonorBenchmark(clear.RootElement) &&
    !clear.RootElement.GetRawText().Contains(donorEndpoint, StringComparison.Ordinal),
    "plain export keeps benchmark property names and runtime endpoint out of payload");
Check(redactions == 1 && !clear.RootElement.GetRawText().Contains(actualValueSentinel, StringComparison.Ordinal),
    "ordinary value redaction still operates");

var direct = WorkspaceBackupArchive.Create(new(messages, donor), null, json, out _, out _);
using var directJson = JsonDocument.Parse(Convert.FromBase64String(JsonSerializer.Deserialize<WorkspaceBackupEnvelope>(direct, json)!.Data));
Check(HasNoDonorBenchmark(directJson.RootElement), "serialization boundary rejects benchmark keys even without portable pre-filter");

var encryptedText = WorkspaceBackupArchive.Create(new(messages, portable), passphrase, json, out encrypted, out _);
var encryptedEnvelope = JsonSerializer.Deserialize<WorkspaceBackupEnvelope>(encryptedText, json)!;
Check(encrypted && encryptedEnvelope.Salt is not null && encryptedEnvelope.Nonce is not null && encryptedEnvelope.Tag is not null &&
    Rejected(() => WorkspaceBackupArchive.Open(encryptedText, "wrong-fixture-passphrase", json)),
    "encryption metadata and wrong passphrase behavior unchanged");
var encryptedPayload = Convert.FromBase64String(encryptedEnvelope.Data);
var encryptionKey = Rfc2898DeriveBytes.Pbkdf2(passphrase, Convert.FromBase64String(encryptedEnvelope.Salt!),
    310_000, HashAlgorithmName.SHA256, 32);
var exportedPlaintext = new byte[encryptedPayload.Length];
try
{
    using var cipher = new AesGcm(encryptionKey, 16);
    cipher.Decrypt(Convert.FromBase64String(encryptedEnvelope.Nonce!), encryptedPayload,
        Convert.FromBase64String(encryptedEnvelope.Tag!), exportedPlaintext,
        Encoding.UTF8.GetBytes("Skai Workspace Backup v1"));
    using var exportedJson = JsonDocument.Parse(exportedPlaintext);
    Check(HasNoDonorBenchmark(exportedJson.RootElement) &&
        !exportedJson.RootElement.GetRawText().Contains(donorEndpoint, StringComparison.Ordinal),
        "independently decrypted export contains no donor benchmark in values or property names");
}
finally { CryptographicOperations.ZeroMemory(encryptionKey); }
var decrypt = WorkspaceBackupArchive.Open(encryptedText, passphrase, json);
Check(decrypt.Payload.Settings?.LocalModelPerformance.Count == 0 &&
    !decrypt.Payload.Conversations![0].Messages[0].Content.Contains(actualValueSentinel, StringComparison.Ordinal),
    "new encrypted backup round-trips without donor history and preserves ordinary redaction");

// Reconstruct a valid pre-fix v1 envelope; no local file or historical archive is opened.
var legacyBytes = JsonSerializer.SerializeToUtf8Bytes(new WorkspaceBackupPayload(Settings: donor), json);
var legacyDigest = Convert.ToHexString(SHA256.HashData(legacyBytes)).ToLowerInvariant();
var legacyEnvelope = new WorkspaceBackupEnvelope("skai.workspace.backup", 1, stamp, false, legacyDigest, Convert.ToBase64String(legacyBytes));
var legacyText = JsonSerializer.Serialize(legacyEnvelope, json);
var legacy = WorkspaceBackupArchive.Open(legacyText, null, json);
Check(legacy.Digest == legacyDigest && legacy.Payload.Settings?.LocalModelPerformance.Count == 0,
    "legacy v1 validates original digest before discarding donor history");
var tampered = legacyEnvelope with { Digest = new string('0', 64) };
Check(Rejected(() => WorkspaceBackupArchive.Open(JsonSerializer.Serialize(tampered, json), null, json)),
    "integrity still fails on tampered legacy payload before restoration");

foreach (var incoming in new[] { decrypt.Payload.Settings!, legacy.Payload.Settings!, donor })
{
    var copy = WorkspaceBackupArchive.KeepMachineSettings(incoming, receiver, json);
    Check(copy.Endpoint == receiver.Endpoint && copy.InterfaceDensity == donor.InterfaceDensity &&
        copy.LocalModelPerformance.Count == 2 && copy.LocalModelPerformance.GetValueOrDefault(recipientKey) == receiverSample &&
        copy.LocalModelPerformance.GetValueOrDefault(recipientLowerKey) == donorSample && !copy.LocalModelPerformance.ContainsKey(donorKey),
        "restore keeps both case-sensitive receiver-local rows without importing a donor row");
    copy.LocalModelPerformance.Clear();
    Check(receiver.LocalModelPerformance.Count == 2, "receiver and restored history are not aliased");
}
return failed ? 1 : 0;
