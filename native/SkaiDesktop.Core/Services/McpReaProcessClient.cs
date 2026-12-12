using System.Diagnostics;
using System.Text;
using System.Text.Json;
using SkaiDesktop.Core.Models;

namespace SkaiDesktop.Core.Services;

/// <summary>Supervises REA's pinned npm MCP process over the existing bounded stdio protocol.</summary>
public sealed class McpReaProcessClient : IMcpClient
{
    public const string PackageVersion = "6.7.0";
    public sealed record VerifiedPackage(string FilePath, string Version, string Sha256, string Integrity);
    private readonly Process _process;
    private readonly McpStdioClient _client;
    private readonly StringBuilder _diagnostics = new();
    private readonly object _diagnosticsGate = new();
    private bool _disposed;

    private McpReaProcessClient(Process process, McpConnectionRegistry registry)
    {
        _process = process;
        _process.ErrorDataReceived += CaptureError;
        _process.BeginErrorReadLine();
        _client = new McpStdioClient("rea", process.StandardOutput.BaseStream, process.StandardInput.BaseStream, connectionRegistry: registry);
    }

    public static McpReaProcessClient Start(McpConnectionRegistry registry)
    {
        ArgumentNullException.ThrowIfNull(registry);
        var start = new ProcessStartInfo
        {
            FileName = OperatingSystem.IsWindows() ? Environment.GetEnvironmentVariable("ComSpec") ?? "cmd.exe" : "npx",
            WorkingDirectory = Path.GetTempPath(),
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        if (OperatingSystem.IsWindows())
        {
            start.ArgumentList.Add("/d");
            start.ArgumentList.Add("/s");
            start.ArgumentList.Add("/c");
            // Static command and arguments; no caller-supplied command text is accepted.
            start.ArgumentList.Add($"npx -y rea-agents@{PackageVersion} mcp");
        }
        else
        {
            start.ArgumentList.Add("-y");
            start.ArgumentList.Add($"rea-agents@{PackageVersion}");
            start.ArgumentList.Add("mcp");
        }
        start.Environment["NO_COLOR"] = "1";
        start.Environment["FORCE_COLOR"] = "0";
        Process process;
        try { process = Process.Start(start) ?? throw new InvalidOperationException("The local Node package runner did not start."); }
        catch (System.ComponentModel.Win32Exception error)
        {
            throw new InvalidOperationException("REA needs Node.js and npm on PATH. Install a supported Node.js release, then reconnect REA.", error);
        }
        return new McpReaProcessClient(process, registry);
    }

    /// <summary>
    /// Validates the package identity required before a future local-archive
    /// launcher is allowed to replace the current npx path. This method does
    /// not start a process or unpack untrusted content.
    /// </summary>
    internal static void ValidateVerifiedPackage(VerifiedPackage package)
    {
        ArgumentNullException.ThrowIfNull(package);
        if (string.IsNullOrWhiteSpace(package.FilePath) || !Path.IsPathFullyQualified(package.FilePath) || !File.Exists(package.FilePath))
            throw new InvalidDataException("The verified MCP package artifact is missing.");
        if (!string.Equals(package.Version, PackageVersion, StringComparison.Ordinal))
            throw new InvalidDataException("The verified MCP package version is not the pinned version.");
        if (package.Sha256.Length != 64 || package.Sha256.Any(character => !Uri.IsHexDigit(character)))
            throw new InvalidDataException("The verified MCP package SHA-256 digest is invalid.");
        if (!package.Integrity.StartsWith("sha512-", StringComparison.Ordinal) || package.Integrity.Length > 256)
            throw new InvalidDataException("The verified MCP package integrity value is invalid.");
    }

    public Task InitializeAsync(CancellationToken cancellationToken = default) => RunWithDiagnosticsAsync(() => _client.InitializeAsync(cancellationToken));

    public Task<IReadOnlyList<McpToolDescriptor>> ListToolsAsync(CancellationToken cancellationToken = default) =>
        RunWithDiagnosticsAsync(() => _client.ListToolsAsync(cancellationToken));

    public Task<McpToolCallResult> CallToolAsync(McpToolDescriptor descriptor, McpToolGrant grant, JsonElement arguments, CancellationToken cancellationToken = default) =>
        RunWithDiagnosticsAsync(() => _client.CallToolAsync(descriptor, grant, arguments, cancellationToken));

    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        await _client.DisposeAsync().ConfigureAwait(false);
        try
        {
            if (!_process.HasExited) _process.Kill(entireProcessTree: true);
            await _process.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(3)).ConfigureAwait(false);
        }
        catch (InvalidOperationException) { }
        catch (System.ComponentModel.Win32Exception) { }
        catch (TimeoutException) { }
        _process.Dispose();
    }

    private void CaptureError(object sender, DataReceivedEventArgs eventArgs)
    {
        if (string.IsNullOrWhiteSpace(eventArgs.Data)) return;
        lock (_diagnosticsGate)
        {
            var line = eventArgs.Data.Trim();
            if (line.Length > 1_000) line = line[..1_000];
            if (_diagnostics.Length + line.Length + 1 > 4_000)
            {
                var trim = Math.Min(_diagnostics.Length, _diagnostics.Length + line.Length + 1 - 4_000);
                _diagnostics.Remove(0, trim);
            }
            _diagnostics.AppendLine(line);
        }
    }

    private async Task RunWithDiagnosticsAsync(Func<Task> operation)
    {
        try { await operation().ConfigureAwait(false); }
        catch (Exception error) { throw WithDiagnostics(error); }
    }

    private async Task<T> RunWithDiagnosticsAsync<T>(Func<Task<T>> operation)
    {
        try { return await operation().ConfigureAwait(false); }
        catch (Exception error) { throw WithDiagnostics(error); }
    }

    private Exception WithDiagnostics(Exception error)
    {
        string diagnostics;
        lock (_diagnosticsGate) diagnostics = _diagnostics.ToString().Trim();
        if (string.IsNullOrWhiteSpace(diagnostics)) return error;
        var state = _process.HasExited ? $" (process exited with code {_process.ExitCode})" : string.Empty;
        return new InvalidOperationException($"REA MCP failed{state}: {diagnostics}", error);
    }
}
