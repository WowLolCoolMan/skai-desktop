using System.Globalization;
using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    private const int ProtocolVersion = 1;
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly Dictionary<string, ActiveTaskExecution> ActiveTaskExecutions = new(StringComparer.Ordinal);
    private static readonly ConcurrentDictionary<string, TaskCompletionSource<JsonElement>> PendingBridgeRequests = new(StringComparer.Ordinal);
    private static Func<AgentResponse, Task>? WriteHostMessage;
    private static readonly object ActiveTaskExecutionsGate = new();
    private static readonly object LocalExecutionGate = new();
    private static int LocalAdmittedTaskCount;
    private static int LocalPeakAdmittedTaskCount;
    private static readonly List<string> LocalExecutionWaitQueue = [];
    private static readonly object RuntimeCapacityGate = new();
    private static RuntimeCapacitySnapshot? CachedRuntimeCapacity;
    private static readonly Dictionary<string, WorkspaceTerminalSession> TerminalSessions = new(StringComparer.Ordinal);
    private static readonly Dictionary<string, string> TerminalSessionProjects = new(StringComparer.Ordinal);
    private static readonly object TerminalSessionsGate = new();
    private static readonly object ProjectAccessGate = new();
    private static readonly Dictionary<string, (string ProjectId, CancellationTokenSource Cancellation, Task Operation)> ProjectAccessOperations = new(StringComparer.Ordinal);
    private static readonly Dictionary<string, ModelPullOperation> ModelPulls = new(StringComparer.Ordinal);
    private static readonly object ModelPullsGate = new();
    private static readonly Dictionary<string, AirLlmInstallOperation> AirLlmInstalls = new(StringComparer.Ordinal);
    private static readonly object AirLlmInstallsGate = new();
    private static readonly Dictionary<string, ImageRuntimeInstallOperation> ImageRuntimeInstalls = new(StringComparer.Ordinal);
    private static readonly object ImageRuntimeInstallsGate = new();
    private static readonly Dictionary<string, ImageGenerationOperation> ImageGenerations = new(StringComparer.Ordinal);
    private static readonly object ImageGenerationsGate = new();
    private static readonly Dictionary<string, MarketplaceDownloadOperation> MarketplaceDownloads = new(StringComparer.Ordinal);
    private static readonly object MarketplaceDownloadsGate = new();
    private static readonly McpConnectionRegistry McpConnections = CreateMcpConnectionRegistry();
    private static readonly Dictionary<string, IMcpClient> ActiveMcpClients = new(StringComparer.Ordinal);
    private static readonly Dictionary<string, IReadOnlyList<McpToolDescriptor>> ActiveMcpTools = new(StringComparer.Ordinal);
    private static readonly object McpClientsGate = new();
    private static readonly object TaskJournalGate = new();
    private static readonly Lazy<OperationJournal> TaskJournal = new(CreateTaskOperationJournal);
    // Credential storage derives a platform profile path in its constructor. Keep it lazy so
    // the disposable benchmark Host never even resolves the user's credential location.
    private static readonly Lazy<CloudVoiceCredentialStore> VoiceCredentials = new(() => new());
    private static readonly Dictionary<string, CancellationTokenSource> ActiveChatCancellations = new(StringComparer.Ordinal);
    private static readonly object ActiveChatCancellationsGate = new();
    private static readonly Dictionary<string, GitHubDeviceAuthorization> GitHubDeviceAuthorizations = new(StringComparer.Ordinal);
    private static readonly object GitHubDeviceAuthorizationsGate = new();
    private static readonly Dictionary<string, GitHubCloneOperation> GitHubClones = new(StringComparer.Ordinal);
    private static readonly object GitHubClonesGate = new();

    private static JsonSettingsStore CreateSettingsStore() =>
        new(Environment.GetEnvironmentVariable("SRAI_SETTINGS_PATH"));

    private static GitHubCredentialStore CreateGitHubCredentialStore() =>
        new(Environment.GetEnvironmentVariable("SRAI_GITHUB_CREDENTIAL_PATH"));

    private static ScheduledTaskStore CreateScheduledTaskStore() =>
        new(Environment.GetEnvironmentVariable("SRAI_SCHEDULED_TASKS_PATH"));

    private static ProjectStore CreateProjectStore() =>
        new(Environment.GetEnvironmentVariable("SRAI_PROJECTS_PATH"));

    private static WorkspaceUndoStore CreateUndoStore() =>
        new(Environment.GetEnvironmentVariable("SRAI_UNDO_PATH"));

    private static AgentTaskArtifactStore CreateTaskStore() =>
        new(Environment.GetEnvironmentVariable("SRAI_TASKS_PATH"));
}
