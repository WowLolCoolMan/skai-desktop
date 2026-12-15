using System.Text.Json;
using SkaiDesktop.Core.Models;
using SkaiDesktop.Core.Services;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    private static AgentResponse StartLocalArtifactRun(AgentRequest request)
    {
        LocalArtifactRunSnapshot result;
        lock (TaskJournalGate)
            result = CreateLocalArtifactRunStore().Start(
                RequiredBoundedString(request, "conversationId", 128),
                RequiredBoundedString(request, "operationKey", 128),
                RequiredBoundedString(request, "artifactType", 64),
                RequiredBoundedString(request, "format", 8));
        return new(ProtocolVersion, request.Id, true, result);
    }

    private static AgentResponse CompleteLocalArtifactRun(AgentRequest request)
    {
        if (request.Params is not { } parameters || !parameters.TryGetProperty("artifact", out var value) || value.ValueKind != System.Text.Json.JsonValueKind.Object)
            throw new InvalidOperationException("A local artifact result is required.");
        var artifact = value.Deserialize<ChatArtifact>(JsonOptions) ?? throw new InvalidOperationException("The local artifact result is invalid.");
        LocalArtifactRunSnapshot result;
        lock (TaskJournalGate)
            result = CreateLocalArtifactRunStore().Complete(RequiredBoundedString(request, "runId", 80), RequiredBoundedString(request, "conversationId", 128), artifact);
        return new(ProtocolVersion, request.Id, true, result);
    }

    private static AgentResponse GetLocalArtifactRun(AgentRequest request)
    {
        LocalArtifactRunSnapshot result;
        lock (TaskJournalGate)
            result = CreateLocalArtifactRunStore().Get(RequiredBoundedString(request, "runId", 80), RequiredBoundedString(request, "conversationId", 128));
        return new(ProtocolVersion, request.Id, true, result);
    }

    private static AgentResponse CancelLocalArtifactRun(AgentRequest request)
    {
        LocalArtifactRunSnapshot result;
        lock (TaskJournalGate)
            result = CreateLocalArtifactRunStore().Cancel(RequiredBoundedString(request, "runId", 80), RequiredBoundedString(request, "conversationId", 128));
        return new(ProtocolVersion, request.Id, true, result);
    }

    private static AgentResponse FailLocalArtifactRun(AgentRequest request)
    {
        LocalArtifactRunSnapshot result;
        lock (TaskJournalGate)
            result = CreateLocalArtifactRunStore().Fail(
                RequiredBoundedString(request, "runId", 80),
                RequiredBoundedString(request, "conversationId", 128),
                RequiredBoundedString(request, "reason", 800));
        return new(ProtocolVersion, request.Id, true, result);
    }

    private static AgentResponse RetryLocalArtifactRun(AgentRequest request)
    {
        LocalArtifactRunSnapshot result;
        lock (TaskJournalGate)
            result = CreateLocalArtifactRunStore().Retry(
                RequiredBoundedString(request, "runId", 80),
                RequiredBoundedString(request, "conversationId", 128),
                RequiredBoundedString(request, "operationKey", 128));
        return new(ProtocolVersion, request.Id, true, result);
    }
}
