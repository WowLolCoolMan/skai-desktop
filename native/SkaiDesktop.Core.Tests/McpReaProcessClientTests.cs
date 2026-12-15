using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class McpReaProcessClientTests
{
    public static void Run()
    {
        var root = Path.Combine(Path.GetTempPath(), $"skai-rea-verified-{Guid.NewGuid():N}");
        Directory.CreateDirectory(root);
        var packagePath = Path.Combine(root, "rea-agents-6.7.0.tgz");
        File.WriteAllText(packagePath, "synthetic verified package");
        try
        {
            McpReaProcessClient.ValidateVerifiedPackage(new(packagePath, "6.7.0", new string('a', 64), "sha512-synthetic"));
            Check(true, "REA launcher accepts a present, pinned, structurally verified package descriptor without starting a process");
            ExpectFailure(() => McpReaProcessClient.ValidateVerifiedPackage(new(packagePath, "6.8.0", new string('a', 64), "sha512-synthetic")), "REA launcher rejects an unpinned package descriptor");
            ExpectFailure(() => McpReaProcessClient.ValidateVerifiedPackage(new(packagePath, "6.7.0", "not-a-digest", "sha512-synthetic")), "REA launcher rejects a malformed package digest");
            ExpectFailure(() => McpReaProcessClient.ValidateVerifiedPackage(new(Path.Combine(root, "missing.tgz"), "6.7.0", new string('a', 64), "sha512-synthetic")), "REA launcher rejects a missing package artifact");
        }
        finally { if (Directory.Exists(root)) Directory.Delete(root, recursive: true); }
    }

    private static void ExpectFailure(Action action, string message)
    {
        try { action(); throw new Exception("Expected the descriptor to be rejected."); }
        catch (InvalidDataException) { Check(true, message); }
    }
}
