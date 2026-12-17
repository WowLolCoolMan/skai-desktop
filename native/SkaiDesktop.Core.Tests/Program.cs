// Core test runner. Each area lives in its own *Tests.cs file; they run in this order
// and the run stops at the first failed Check (see TestSupport.cs).

if (args.Length == 1 && args[0].Equals("--retired-model-selection", StringComparison.OrdinalIgnoreCase))
{
    await RetiredModelSelectionTests.RunAsync();
    Console.WriteLine("Selected retired model checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--model-library", StringComparison.OrdinalIgnoreCase))
{
    await ModelLibraryTests.RunAsync();
    Console.WriteLine("Selected Model Library checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--chat-provider", StringComparison.OrdinalIgnoreCase))
{
    await ChatProviderTests.RunAsync();
    Console.WriteLine("Selected chat-provider checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--voice-models", StringComparison.OrdinalIgnoreCase))
{
    VoiceModelTests.Run();
    Console.WriteLine("Selected voice model checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--workspace-sandbox", StringComparison.OrdinalIgnoreCase))
{
    await LocalStorageAndWorkspaceTests.RunAsync();
    Console.WriteLine("Selected workspace and sandbox checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--instruction-conflicts", StringComparison.OrdinalIgnoreCase))
{
    InstructionConflictTests.Run();
    Console.WriteLine("Selected instruction-conflict checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--image-generation", StringComparison.OrdinalIgnoreCase))
{
    await ImageGenerationTests.RunAsync();
    Console.WriteLine("Selected image-generation checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--chat-message", StringComparison.OrdinalIgnoreCase))
{
    ChatMessageTests.Run();
    Console.WriteLine("Selected chat-message checks passed.");
    return;
}
if (args.Length == 1 && args[0].Equals("--local-artifact-runs", StringComparison.OrdinalIgnoreCase))
{
    LocalArtifactRunStoreTests.Run();
    Console.WriteLine("Selected local artifact run checks passed.");
    return;
}

await DiagnosticsTests.RunAsync();
ProductIdentityTests.Run();
await LocalStorageAndWorkspaceTests.RunAsync();
VoiceModelTests.Run();
CatalogTests.Run();
await ProjectHealthTests.RunAsync();
await ModelLibraryTests.RunAsync();
LocalExecutionCapacityPolicyTests.Run();
ModelContextCompatibilityTests.Run();
await LocalRuntimeCapacityTests.RunAsync();
await ChatProviderTests.RunAsync();
DocumentsOnlyPromptTests.Run();
await RetiredModelSelectionTests.RunAsync();
await ImageGenerationTests.RunAsync();
await AttachmentTests.RunAsync();
await BoundedReadTests.RunAsync();
await ConversationArchiveTests.RunAsync();
ConversationForkTests.Run();
ConversationMessageSearchTests.Run();
PetWanderPlannerTests.Run();
await WebSearchTests.RunAsync();
await PersonaKnowledgeTests.RunAsync();
await GitHubTests.RunAsync();
await CloudVoiceCredentialTests.RunAsync();
ChatMessageTests.Run();
PromptVariableTests.Run();
OpenApiToolDiscoveryTests.Run();
ExternalLinkTests.Run();
OperationJournalTests.Run();
LocalArtifactRunStoreTests.Run();
OperationServiceTests.Run();
InstructionConflictTests.Run();
WorkflowServiceTests.Run();
WorkflowRunServiceTests.Run();
WorkflowApprovalTimingTests.Run();
WorkflowCapabilityGateTests.Run();
ReadOnlyWorkspaceAdapterTests.Run();
ChatMessageQueueTests.Run();
ChatMessageQueueStoreTests.Run();
ConversationSearchTests.Run();
ScheduledTaskTests.Run();
NavigationHistoryTests.Run();
ModelComparisonPolicyTests.Run();
ModelCouncilPolicyTests.Run();
SkillPackageInstallerTests.Run();
SkillReviewPreviewExport.Run();
McpToolPermissionGateTests.Run();
await McpStdioClientTests.RunAsync();
McpConnectionRegistryTests.Run();
await McpStreamableHttpClientTests.RunAsync();
await McpMarketplaceDownloadTests.RunAsync();
McpReaProcessClientTests.Run();
AtomicFileWriterTests.Run();
await ReleaseManifestVerifierTests.RunAsync();
ConversationContextPlannerTests.Run();
await SemanticConversationCompactorTests.RunAsync();
MemoryStoreTests.Run();
DocumentCorpusStoreTests.Run();
StatusMessageHistoryTests.Run();
MemoryPromptContextTests.Run();
await AgentTaskArtifactTests.RunAsync();
ProjectVerificationTests.Run();
StartupRecoveryTests.Run();

ModelFitQueueTests.Run();
await ModelFitCapacityProbeTests.RunAsync();
await ModelFitCapacityAdapterTests.RunAsync();
Console.WriteLine("Native core checks passed.");
