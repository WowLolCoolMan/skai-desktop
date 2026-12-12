// Every non-secret user preference, saved as settings.json.
// Depends on: nothing (plain data).
// Used by: JsonSettingsStore (load/save), OpenAiCompatibleProvider (endpoint, model, temperature),
// and the Agent Host settings protocol. Secrets (API keys, tokens) never go here.

namespace SkaiDesktop.Core.Models;

public sealed class AppSettings
{
    /// <summary>Explicit local task queue ordering. FIFO remains the default.</summary>
    public string TaskQueuePolicy { get; set; } = "fifo";
    public string Endpoint { get; set; } = "http://localhost:11434/v1";
    public string Model { get; set; } = "llama3.2";
    public string ModelProvider { get; set; } = "Ollama";
    /// <summary>Optional local model assigned to delegated coding subagents.</summary>
    public string SubagentModel { get; set; } = "";
    public string SubagentModelProvider { get; set; } = "";
    public long? SubagentModelSizeBytes { get; set; }
    public int? SubagentModelContextLength { get; set; }
    /// <summary>Optional local model assigned to manager coding tasks.</summary>
    public string CodingModel { get; set; } = "";
    public string CodingModelProvider { get; set; } = "";
    public long? CodingModelSizeBytes { get; set; }
    public int? CodingModelContextLength { get; set; }
    /// <summary>Explicitly opt into retrying a local model through AirLLM after a capacity/compatibility failure.</summary>
    public bool AirLlmAutoFallbackEnabled { get; set; }
    /// <summary>Allows model repositories that require custom Python code. Off by default.</summary>
    public bool AirLlmAllowRemoteCode { get; set; }
    /// <summary>Python executable used by the optional AirLLM sidecar.</summary>
    public string AirLlmPythonPath { get; set; } = "python";
    /// <summary>Optional local directory for Hugging Face downloads and AirLLM layer shards.</summary>
    public string? AirLlmCachePath { get; set; }
    /// <summary>AirLLM weight compression: none, 4bit, or 8bit.</summary>
    public string AirLlmCompression { get; set; } = "none";
    /// <summary>AirLLM device selector: auto, cpu, cuda, or mps.</summary>
    public string AirLlmDevice { get; set; } = "auto";
    public bool AirLlmDeleteOriginal { get; set; }
    public List<string> PinnedModels { get; set; } = [];
    public List<PinnedModelConnection> PinnedModelConnections { get; set; } = [];
    public Dictionary<string, LocalModelPerformance> LocalModelPerformance { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public string VisionApiFormat { get; set; } = "auto";
    public string VisionCapabilityOverride { get; set; } = "auto";
    public double Temperature { get; set; } = 0.7;

    /// <summary>
    /// Per-request JSON schema that constrains the model's reply (Ollama "format", OpenAI-compatible
    /// "response_format"). Set for structured tasks such as persona drafting; never persisted.
    /// </summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public string? ResponseJsonSchema { get; set; }
    /// <summary>Bounded response-budget preference: adaptive, light, standard, high, or ultra.</summary>
    public string EffortMode { get; set; } = "standard";
    /// <summary>Optional Ollama context window override. Zero leaves the runtime default unchanged.</summary>
    public int OllamaContextWindowTokens { get; set; }
    /// <summary>Optional local RAM budget for concurrent coding tasks. Zero means automatic.</summary>
    public long LocalRamBudgetBytes { get; set; }
    /// <summary>Optional local GPU memory budget for concurrent coding tasks. Zero means automatic.</summary>
    public long LocalGpuBudgetBytes { get; set; }
    /// <summary>Highest simultaneous local task count observed by this host. Informational only.</summary>
    public int ObservedLocalConcurrency { get; set; }
    public DateTimeOffset? ObservedLocalConcurrencyAtUtc { get; set; }
    /// <summary>When enabled, sends bounded full text for text/PDF attachments instead of ranked chunks.</summary>
    public bool FullTextContextInjectionEnabled { get; set; }
    public bool WebSearchEnabled { get; set; }
    public bool SmartPromptRewritingEnabled { get; set; }
    public bool MemoryInjectionEnabled { get; set; }
    public List<string> WorkspaceRouteHistory { get; set; } = [];
    /// <summary>Bounded unsent composer drafts keyed by workspace.</summary>
    public Dictionary<string, string> WorkspaceDrafts { get; set; } = new(StringComparer.Ordinal);
    /// <summary>Bounded split-chat ratios keyed by workspace and project context.</summary>
    public Dictionary<string, double> SplitChatRatios { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public bool VoiceOutputEnabled { get; set; }
    /// <summary>Voice runtime used by normal conversational replies.</summary>
    public string VoicePrimaryModelId { get; set; } = "os-native";
    /// <summary>Voice runtime selected for constrained/low-resource mode.</summary>
    public string VoiceLowResourceModelId { get; set; } = "os-native";
    public bool VoiceLowResourceModeEnabled { get; set; }
    public string VoiceProfileId { get; set; } = "skai-neutral";
    public List<VoiceProfile> VoiceProfiles { get; set; } = [];
    public string AccentColor { get; set; } = "cyan";
    public string ThemeMode { get; set; } = "light";
    /// <summary>Ambient workspace backdrop preset. Kept separate from the light/dark palette.</summary>
    public string BackdropPreset { get; set; } = "none";
    /// <summary>Disables decorative backdrop motion while retaining the selected visual preset.</summary>
    public bool ReduceMotion { get; set; }
    /// <summary>Enables local-only developer diagnostics and verbose inspection surfaces.</summary>
    public bool DeveloperMode { get; set; }
    public string InterfaceDensity { get; set; } = "comfortable";
    public string HostLabel { get; set; } = "This device";
    /// <summary>Optional explicit value used only when a reviewed prompt contains {{USER_NAME}}.</summary>
    public string PromptUserName { get; set; } = "";
    /// <summary>Model inference is always local; this remains for legacy settings compatibility.</summary>
    public bool RequireLocalModelEndpoints { get; set; } = true;
    public string ComfyEndpoint { get; set; } = "http://127.0.0.1:8188";
    public string ImageWorkflow { get; set; } = "";
    /// <summary>Optional ComfyUI API workflow that produces a GLB for coding-agent asset generation.</summary>
    public string ThreeDWorkflow { get; set; } = "";
    public string GitHubAppClientId { get; set; } = "";
    public List<string> ChatFolders { get; set; } = [];
    /// <summary>Bounded local prompt snippets; never sent unless inserted or explicitly expanded.</summary>
    public List<PromptSnippet> PromptSnippets { get; set; } = [];
    /// <summary>Bounded local reusable AI roles/personas.</summary>
    public List<SavedPersona> SavedPersonas { get; set; } = [];
    /// <summary>When true, the built-in local Support persona stays removed until the user explicitly restores it.</summary>
    public bool LocalSupportPersonaRemoved { get; set; }
    public string? ActivePersonaId { get; set; }
    /// <summary>Bounded local reusable bundles of instructions, knowledge, and tool guidance.</summary>
    public List<SavedPreset> SavedPresets { get; set; } = [];
    /// <summary>Inactivity retention for individual and group Persona Workshop threads, in minutes. One hour by default.</summary>
    public int PersonaConversationRetentionMinutes { get; set; } = 60;
    /// <summary>Inactivity retention for regular conversations. Zero keeps them until manually removed.</summary>
    public int ChatRetentionDays { get; set; }
    /// <summary>Retention for terminal agent task records. Zero keeps them until manually removed.</summary>
    public int TaskRetentionDays { get; set; }
    /// <summary>Retention for completed operation journal records. Zero keeps them until manually removed.</summary>
    public int TaskLogRetentionDays { get; set; }

    // Optional "About you" details the user chooses to share with every chat and persona. Empty
    // means not shared; the model is never told a value the user left blank.
    public string UserName { get; set; } = string.Empty;
    public string UserGender { get; set; } = string.Empty;
    public int UserAge { get; set; }
    public string? ActivePresetId { get; set; }
    /// <summary>Bounded local web bookmarks; links open only after explicit user action.</summary>
    public List<Quicklink> Quicklinks { get; set; } = [];
    public List<string> InstalledPlugins { get; set; } = [];
    public string? ProjectPath { get; set; }
    public string? ProjectInstructions { get; set; }
    /// <summary>Last reviewed project file that can be resumed without reopening the file browser.</summary>
    public string? LastProjectFileProjectId { get; set; }
    public string? LastProjectFilePath { get; set; }
    /// <summary>Bounded relative project-file tabs for the active coding project.</summary>
    public string? OpenProjectFileProjectId { get; set; }
    public List<string> OpenProjectFiles { get; set; } = [];
    /// <summary>Bounded expanded-folder state keyed by local project identity.</summary>
    public Dictionary<string, List<string>> ExpandedProjectFolders { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

/// <summary>Running average of measured local response speed for one endpoint + model.</summary>
public sealed record LocalModelPerformance(int Samples, double EstimatedTokensPerSecond, long TimeToFirstTokenMilliseconds, DateTimeOffset LastMeasuredAt, long? AverageGenerationMilliseconds = null)
{
    /// <summary>Dictionary key in <see cref="AppSettings.LocalModelPerformance"/>: normalized endpoint + newline + model ID.</summary>
    public static string Key(string endpoint, string model) => endpoint.Trim().TrimEnd('/').ToLowerInvariant() + "\n" + model;

    /// <summary>
    /// Folds one measured response into the running average. Speed is estimated as
    /// characters / 4 per second after the first token (a rough token count).
    /// </summary>
    public static LocalModelPerformance AddSample(LocalModelPerformance? previous, int responseCharacters,
        long elapsedMilliseconds, long firstTokenMilliseconds, DateTimeOffset measuredAt)
    {
        var durationSeconds = Math.Max(0.001, (elapsedMilliseconds - firstTokenMilliseconds) / 1000d);
        var estimatedTokensPerSecond = Math.Max(0.1, responseCharacters / 4d / durationSeconds);
        var samples = (previous?.Samples ?? 0) + 1;
        var averageRate = previous is null
            ? estimatedTokensPerSecond
            : previous.EstimatedTokensPerSecond + (estimatedTokensPerSecond - previous.EstimatedTokensPerSecond) / samples;
        var averageFirstToken = previous is null
            ? firstTokenMilliseconds
            : (long)Math.Round(previous.TimeToFirstTokenMilliseconds + (firstTokenMilliseconds - previous.TimeToFirstTokenMilliseconds) / (double)samples);
        var generationMilliseconds = Math.Max(1, elapsedMilliseconds - firstTokenMilliseconds);
        var averageGeneration = previous?.AverageGenerationMilliseconds is { } previousGeneration
            ? (long)Math.Round(previousGeneration + (generationMilliseconds - previousGeneration) / (double)samples)
            : generationMilliseconds;
        return new LocalModelPerformance(samples, averageRate, averageFirstToken, measuredAt, averageGeneration);
    }
}
public sealed record PinnedModelConnection(string Provider, string Model, string Endpoint);
