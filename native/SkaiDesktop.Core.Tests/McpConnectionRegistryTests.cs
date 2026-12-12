using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;
using static TestSupport;

internal static class McpConnectionRegistryTests
{
    public static void Run()
    {
        var path = Path.Combine(Path.GetTempPath(), "skai-mcp-" + Guid.NewGuid().ToString("N"), "connections.json");
        try
        {
        var registry = new McpConnectionRegistry(new McpConnectionStore(path));
        var configured = registry.Configure("connection-1", "test-server", "stdio", "sha256:manifest");
        Check(configured.State == McpConnectionStates.Configured, "MCP connection starts configured");
        configured.PackageVersion = "6.7.0";
        configured.PackageSource = "https://registry.npmjs.org/rea-agents";
        configured.PackageIntegrity = "sha512-synthetic";
        configured.PackageSizeBytes = 42;
        new McpConnectionStore(path).Save([configured]);
        var packageMetadata = new McpConnectionStore(path).Load().Single();
        Check(packageMetadata.PackageVersion == "6.7.0" && packageMetadata.PackageSource.Contains("rea-agents", StringComparison.Ordinal) && packageMetadata.PackageIntegrity.StartsWith("sha512-", StringComparison.Ordinal) && packageMetadata.PackageSizeBytes == 42, "reviewed MCP package metadata survives store reload");
        registry = new McpConnectionRegistry(new McpConnectionStore(path));
        registry.MarkHealthy("connection-1");
        var descriptor = new McpToolDescriptor { ServerId = "test-server", ToolName = "list-files", Description = "Lists files.", InputSchemaJson = "{}", RequiredCapabilities = [McpCapabilities.InvokeRead] };
        registry.Authorize(descriptor, new McpToolGrant { ServerId = "test-server", ToolName = "list-files", ConnectionId = "connection-1", ApprovalId = "approval-1", Capabilities = [McpCapabilities.InvokeRead] });
        Check(true, "healthy MCP connection permits an explicitly granted tool");
        registry.Revoke("connection-1");
        var refused = false;
        try { registry.Authorize(descriptor, new McpToolGrant { ServerId = "test-server", ToolName = "list-files", ConnectionId = "connection-1", ApprovalId = "approval-1", Capabilities = [McpCapabilities.InvokeRead] }); }
        catch (UnauthorizedAccessException) { refused = true; }
        Check(refused && registry.Get("connection-1").State == McpConnectionStates.Revoked, "revoked MCP connection denies new calls");
        refused = false;
        try { registry.MarkHealthy("connection-1"); }
        catch (InvalidOperationException) { refused = true; }
        Check(refused, "revoked MCP connection cannot be silently reactivated");
        refused = false;
        try { registry.Configure("connection-1", "replacement-server", "streamable-http"); }
        catch (InvalidOperationException) { refused = true; }
        Check(refused && registry.Get("connection-1").State == McpConnectionStates.Revoked
            && registry.Get("connection-1").ServerId == "test-server", "revoked MCP connection identity cannot be overwritten to bypass revocation");
        var reloaded = new McpConnectionRegistry(new McpConnectionStore(path));
        Check(reloaded.Get("connection-1").State == McpConnectionStates.Revoked, "MCP connection revocation survives store reload");
        }
        finally { if (File.Exists(path)) Directory.Delete(Path.GetDirectoryName(path)!, recursive: true); }
    }
}
