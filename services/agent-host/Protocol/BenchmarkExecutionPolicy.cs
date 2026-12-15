using System.Text.Json;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;

namespace SkaiDesktop.AgentHost.Protocol;

/// <summary>Fail-closed restrictions for the disposable, local-only Coding benchmark.</summary>
internal static class BenchmarkExecutionPolicy
{
    private static readonly HashSet<string> AllowedMethods = new(StringComparer.Ordinal)
    {
        "runtime.health", "models.list", "models.runtime.status", "projects.list",
        "project.files", "project.file.read", "project.file.write", "project.file.undo", "project.checks.list",
        "project.activity.list", "tasks.list", "tasks.plan", "tasks.queue", "tasks.execute", "tasks.cancel", "tasks.retry",
        "tasks.approve", "tasks.deny", "conversations.list", "conversations.search", "conversation.save",
        "conversation.metadata.save", "settings.get", "chat.complete", "chat.cancel", "browser.preview.inspect",
    };

    public static bool Enabled => string.Equals(Environment.GetEnvironmentVariable("SKAI_BENCHMARK_MODE"), "true", StringComparison.Ordinal);

    public static string ProjectId => Required("SKAI_BENCHMARK_PROJECT_ID");
    public static string ProjectRoot => Path.GetFullPath(Required("SKAI_BENCHMARK_PROJECT_ROOT"));
    public static string Model => Required("SKAI_BENCHMARK_MODEL");

    public static void ValidateStartup()
    {
        if (!Enabled) return;
        var sandbox = Path.GetFullPath(Required("SKAI_BENCHMARK_SANDBOX_ROOT"));
        var projectRoot = ProjectRoot;
        if (!Directory.Exists(sandbox) || !Directory.Exists(projectRoot) || !IsWithin(sandbox, projectRoot) || SamePath(sandbox, projectRoot))
            throw new UnauthorizedAccessException("Benchmark Agent Host requires an existing project directory inside its disposable sandbox.");
        if (ContainsReparsePoint(projectRoot))
            throw new UnauthorizedAccessException("Benchmark project roots cannot contain junctions or symbolic links.");
        if (!string.Equals(Environment.GetEnvironmentVariable("SKAI_SKIP_LEGACY_DATA_MIGRATION"), "true", StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException("Legacy profile migration must be disabled in benchmark mode.");

        foreach (var variable in new[] { "APPDATA", "LOCALAPPDATA", "DOTNET_CLI_HOME" })
        {
            var configured = Path.GetFullPath(Required(variable));
            if (!IsWithin(sandbox, configured) || SamePath(sandbox, configured))
                throw new UnauthorizedAccessException($"Benchmark {variable} must remain inside the disposable sandbox.");
        }
        // Windows GetFolderPath can ignore redirected APPDATA values. Every Host store is
        // therefore required to have an explicit sandbox path below; do not resolve a default
        // profile directory during benchmark startup.
        var storeVariables = new[]
        {
            "SRAI_SETTINGS_PATH", "SRAI_PROJECTS_PATH", "SRAI_GITHUB_CREDENTIAL_PATH", "SRAI_SCHEDULED_TASKS_PATH",
            "SRAI_UNDO_PATH", "SRAI_TASKS_PATH", "SRAI_OPERATIONS_PATH", "SRAI_CONVERSATIONS_PATH", "SRAI_MEMORY_PATH",
            "SRAI_CORPUS_PATH", "SRAI_CHAT_QUEUE_PATH", "SRAI_QUEUE_PATH", "SRAI_MCP_CONNECTIONS_PATH",
            "SRAI_LOCAL_ARTIFACTS_PATH", "SRAI_ATTACHMENT_DRAFTS_PATH", "SRAI_LOG_DIRECTORY",
        };
        foreach (var variable in storeVariables)
        {
            var configured = Path.GetFullPath(Required(variable));
            if (!IsWithin(sandbox, configured) || SamePath(sandbox, configured))
                throw new UnauthorizedAccessException($"Benchmark store {variable} must remain inside the disposable sandbox.");
        }

        var projectsPath = Required("SRAI_PROJECTS_PATH");
        var projects = new ProjectStore(projectsPath).Load();
        if (projects.Count != 1 || !string.Equals(projects[0].Id, ProjectId, StringComparison.Ordinal)
            || projects[0].FolderPaths.Count != 1 || !SamePath(projects[0].FolderPaths[0], projectRoot))
            throw new UnauthorizedAccessException("Benchmark project metadata must contain exactly the single configured project grant.");
        ValidateOllamaEndpoint(Required("SKAI_BENCHMARK_OLLAMA_ENDPOINT"));
        ValidateBenchmarkPreviewUrl(Required("SKAI_BENCHMARK_PREVIEW_URL"));
    }

    public static void ValidateRequest(AgentRequest request)
    {
        if (!Enabled) return;
        if (!AllowedMethods.Contains(request.Method))
            throw new UnauthorizedAccessException($"The '{request.Method}' operation is disabled in the isolated benchmark.");

        var parameters = request.Params;
        if (request.Method.StartsWith("project.", StringComparison.Ordinal)
            || request.Method == "project.files")
            RequireProjectParameter(parameters, "id");
        if (request.Method == "browser.preview.inspect")
        {
            RequireProjectParameter(parameters, "projectId");
            var requestedPreviewUrl = ReadString(parameters, "url");
            if (requestedPreviewUrl is not null
                && !string.Equals(requestedPreviewUrl, Required("SKAI_BENCHMARK_PREVIEW_URL"), StringComparison.Ordinal))
                throw new UnauthorizedAccessException("Benchmark preview access is limited to the private sandbox index.html URL.");
        }
        if (request.Method == "tasks.plan")
        {
            RequireProjectParameter(parameters, "projectId");
            if (ReadString(parameters, "environment") is { } environment && !environment.Equals("local", StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException("Benchmark coding tasks cannot use worktrees or external environments.");
            // The normal Coding composer omits model fields because the Host normally
            // inherits the active chat selection. In benchmark mode the task handler
            // pins those omitted values to Ollama + Model; reject only an explicit drift.
            if (ReadString(parameters, "modelProvider") is { } provider && !provider.Equals("Ollama", StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException("Benchmark coding tasks must use local Ollama.");
            if (ReadString(parameters, "model") is { } model && !model.Equals(Model, StringComparison.Ordinal))
                throw new UnauthorizedAccessException("Benchmark coding tasks must use the pinned model.");
            if (ReadString(parameters, "gitHubIssueUrl") is { Length: > 0 })
                throw new UnauthorizedAccessException("External issue references are disabled in the isolated benchmark.");
            if (parameters is not { ValueKind: JsonValueKind.Object } value
                || !value.TryGetProperty("requiresApproval", out var approval) || approval.ValueKind != JsonValueKind.True)
                throw new UnauthorizedAccessException("Benchmark coding tasks must require explicit user approval.");
        }
        if (request.Method is "tasks.queue" or "tasks.execute" or "tasks.retry" or "tasks.cancel" or "tasks.approve" or "tasks.deny")
        {
            var taskId = ReadString(parameters, "id") ?? throw new UnauthorizedAccessException("A benchmark task ID is required.");
            var task = new AgentTaskArtifactStore(Required("SRAI_TASKS_PATH")).Get(taskId);
            if (!string.Equals(task.ProjectId, ProjectId, StringComparison.Ordinal)
                || !string.Equals(task.Environment, "local", StringComparison.OrdinalIgnoreCase)
                || !string.Equals(task.ModelProvider, "Ollama", StringComparison.OrdinalIgnoreCase)
                || !string.Equals(task.Model, Model, StringComparison.Ordinal))
                throw new UnauthorizedAccessException("The benchmark task does not match its single project, local provider, and pinned model.");
        }
        if (request.Method == "chat.complete")
        {
            if (ReadString(parameters, "provider") is not { } provider || !provider.Equals("Ollama", StringComparison.OrdinalIgnoreCase)
                || ReadString(parameters, "model") is not { } model || !model.Equals(Model, StringComparison.Ordinal))
                throw new UnauthorizedAccessException("Benchmark completions must use the pinned local Ollama model.");
            ValidateOllamaEndpoint(ReadString(parameters, "endpoint") ?? string.Empty);
            if (parameters is { ValueKind: JsonValueKind.Object } value && value.TryGetProperty("apiKey", out var apiKey)
                && apiKey.ValueKind is not (JsonValueKind.Null or JsonValueKind.Undefined)
                && !(apiKey.ValueKind == JsonValueKind.String && string.IsNullOrEmpty(apiKey.GetString())))
                throw new UnauthorizedAccessException("Credentials are not permitted in benchmark requests.");
            if (ReadString(parameters, "projectId") is { } projectId && !string.Equals(projectId, ProjectId, StringComparison.Ordinal))
                throw new UnauthorizedAccessException("Benchmark chat cannot access a different project.");
        }
        if (request.Method is "models.list" or "models.runtime.status")
        {
            if (ReadString(parameters, "provider") is { } provider && !provider.Equals("Ollama", StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException("Benchmark model discovery is restricted to local Ollama.");
            ValidateOllamaEndpoint(ReadString(parameters, "endpoint") ?? string.Empty);
        }
    }

    public static bool IsCodingActionAllowed(string? action) => !Enabled || action is "read_file" or "write_file" or "replace_text" or "preview_page" or "done";

    public static IReadOnlyList<string> FilterCapabilities(IEnumerable<string> capabilities) =>
        Enabled ? capabilities.Where(AllowedMethods.Contains).Distinct(StringComparer.Ordinal).ToArray() : capabilities.ToArray();

    private static void RequireProjectParameter(JsonElement? parameters, string name)
    {
        if (!string.Equals(ReadString(parameters, name), ProjectId, StringComparison.Ordinal))
            throw new UnauthorizedAccessException("The request is outside the single benchmark project grant.");
    }

    private static string? ReadString(JsonElement? parameters, string name) =>
        parameters is { ValueKind: JsonValueKind.Object } value && value.TryGetProperty(name, out var property) && property.ValueKind == JsonValueKind.String
            ? property.GetString()
            : null;

    private static void ValidateOllamaEndpoint(string endpoint)
    {
        if (!Uri.TryCreate(endpoint, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttp
            || uri.Port != 11434 || !string.IsNullOrEmpty(uri.UserInfo) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment)
            || !uri.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase)
            || !(uri.AbsolutePath is "" or "/" or "/v1" or "/v1/"))
            throw new UnauthorizedAccessException("Benchmark model traffic is restricted to http://127.0.0.1:11434/v1.");
    }

    private static void ValidateBenchmarkPreviewUrl(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttp
            || !uri.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase) || uri.Port is < 1 or > 65_535
            || !System.Text.RegularExpressions.Regex.IsMatch(uri.AbsolutePath, @"^/benchmark-[a-f0-9]{48}/index\.html$", System.Text.RegularExpressions.RegexOptions.CultureInvariant)
            || !string.IsNullOrEmpty(uri.UserInfo) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment))
            throw new UnauthorizedAccessException("Benchmark preview must use the private loopback index.html route.");
    }

    private static string Required(string name) => Environment.GetEnvironmentVariable(name) is { Length: > 0 } value
        ? value
        : throw new UnauthorizedAccessException($"Benchmark Agent Host configuration is missing {name}.");

    private static bool IsWithin(string root, string candidate)
    {
        var relative = Path.GetRelativePath(root, candidate);
        return relative == "." || (!Path.IsPathRooted(relative) && relative != ".." && !relative.StartsWith(".." + Path.DirectorySeparatorChar, StringComparison.Ordinal));
    }

    private static bool SamePath(string left, string right) => string.Equals(Path.GetFullPath(left).TrimEnd(Path.DirectorySeparatorChar), Path.GetFullPath(right).TrimEnd(Path.DirectorySeparatorChar), OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);

    private static bool ContainsReparsePoint(string directory)
    {
        var current = new DirectoryInfo(Path.GetFullPath(directory));
        while (current is not null)
        {
            if ((current.Attributes & FileAttributes.ReparsePoint) != 0) return true;
            current = current.Parent;
        }
        return false;
    }
}
