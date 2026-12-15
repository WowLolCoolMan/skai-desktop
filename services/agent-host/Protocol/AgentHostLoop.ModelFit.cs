using System.Text.Json;
using SkaiDesktop.Core.Services;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    private static ModelFitQueueStore CreateModelFitQueueStore() =>
        new(Environment.GetEnvironmentVariable("SRAI_MODEL_FIT_QUEUE_PATH"));

    private static AgentResponse GetModelFitCapacity(AgentRequest request)
    {
        var snapshot = new ModelFitCapacityProbe().ReadSnapshotAsync().GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, snapshot);
    }

    private static AgentResponse ListModelFitQueue(AgentRequest request)
        => new(ProtocolVersion, request.Id, true, CreateModelFitQueueStore().List());

    private static AgentResponse EnqueueModelFitWork(AgentRequest request)
    {
        var parameters = request.Params ?? throw new InvalidOperationException("model.fit.queue.enqueue requires parameters.");
        var input = parameters.Deserialize<ModelFitQueueRequest>(JsonOptions)
            ?? throw new InvalidOperationException("model.fit.queue.enqueue request was empty.");
        var item = CreateModelFitQueueStore().Enqueue(input);
        return new(ProtocolVersion, request.Id, true, item);
    }

    private static AgentResponse CancelModelFitWork(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        var removed = CreateModelFitQueueStore().Cancel(id);
        return new(ProtocolVersion, request.Id, true, new { removed });
    }

    private static AgentResponse ReleaseModelFitWork(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        var fitState = OptionalString(request, "fitState") ?? "unknown";
        var endpoint = OptionalString(request, "endpoint");
        var item = CreateModelFitQueueStore().Release(id, fitState, endpoint);
        return new(ProtocolVersion, request.Id, true, new { released = item is not null, item });
    }
}
