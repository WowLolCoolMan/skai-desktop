using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Services;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    private static AgentResponse BeginGitHubAuthorization(AgentRequest request)
    {
        var settings = CreateSettingsStore().Load();
        var clientId = OptionalString(request, "clientId")?.Trim() ?? settings.GitHubAppClientId;
        if (string.IsNullOrWhiteSpace(clientId))
            throw new InvalidOperationException("Enter a GitHub App client ID before connecting.");
        var authorization = new GitHubDeviceFlow().BeginAsync(clientId).GetAwaiter().GetResult();
        var id = Guid.NewGuid().ToString("N");
        lock (GitHubDeviceAuthorizationsGate)
        {
            foreach (var expired in GitHubDeviceAuthorizations.Where(item => item.Value.ExpiresAt <= DateTimeOffset.UtcNow).Select(item => item.Key).ToArray())
                GitHubDeviceAuthorizations.Remove(expired);
            GitHubDeviceAuthorizations[id] = authorization;
        }
        return new(ProtocolVersion, request.Id, true, new
        {
            id,
            userCode = authorization.UserCode,
            verificationUri = authorization.VerificationUri.AbsoluteUri,
            expiresAt = authorization.ExpiresAt,
            intervalSeconds = authorization.IntervalSeconds,
            status = "pending"
        });
    }

    private static AgentResponse PollGitHubAuthorization(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        GitHubDeviceAuthorization authorization;
        lock (GitHubDeviceAuthorizationsGate)
        {
            if (!GitHubDeviceAuthorizations.TryGetValue(id, out authorization!))
                throw new InvalidOperationException("The GitHub sign-in session is no longer available. Start again.");
        }
        var result = new GitHubDeviceFlow().PollAsync(authorization).GetAwaiter().GetResult();
        if (result.IsPending)
            return new(ProtocolVersion, request.Id, true, new { id, status = "pending", retryAfterSeconds = result.RetryAfterSeconds ?? authorization.IntervalSeconds });
        var credential = result.Credential ?? throw new InvalidOperationException("GitHub did not return a sign-in credential.");
        CreateGitHubCredentialStore().WriteAsync(credential.AccessToken).GetAwaiter().GetResult();
        lock (GitHubDeviceAuthorizationsGate) GitHubDeviceAuthorizations.Remove(id);
        return new(ProtocolVersion, request.Id, true, new { id, status = "connected" });
    }

    private static AgentResponse CancelGitHubAuthorization(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        lock (GitHubDeviceAuthorizationsGate) GitHubDeviceAuthorizations.Remove(id);
        return new(ProtocolVersion, request.Id, true, new { id, status = "cancelled" });
    }

    private static AgentResponse GetGitHubStatus(AgentRequest request)
    {
        var settings = CreateSettingsStore().Load();
        var storage = CreateGitHubCredentialStore();
        var storageStatus = storage.GetStatus();
        var configured = false;
        string? readError = null;
        if (storageStatus.Available)
        {
            try { configured = !string.IsNullOrWhiteSpace(storage.ReadAsync().GetAwaiter().GetResult()); }
            catch (Exception exception) { readError = exception.Message; }
        }

        return new(ProtocolVersion, request.Id, true, new
        {
            storageAvailable = storageStatus.Available,
            storageMethod = storageStatus.Method,
            storageMessage = storageStatus.Message,
            appClientConfigured = !string.IsNullOrWhiteSpace(settings.GitHubAppClientId),
            credentialConfigured = configured,
            connected = configured,
            message = readError ?? (configured ? "GitHub is connected on this device." : "Connect GitHub before browsing repositories.")
        });
    }

    private static AgentResponse ListGitHubRepositories(AgentRequest request)
    {
        var accessToken = CreateGitHubCredentialStore().ReadAsync().GetAwaiter().GetResult();
        if (string.IsNullOrWhiteSpace(accessToken))
            throw new InvalidOperationException("Connect GitHub before browsing repositories.");

        var api = new GitHubApiClient();
        var account = api.GetAccountAsync(accessToken).GetAwaiter().GetResult();
        var repositories = api.ListRepositoriesAsync(accessToken).GetAwaiter().GetResult();
        return new(ProtocolVersion, request.Id, true, new
        {
            account = new { login = account.Login, displayName = account.DisplayName, avatarUrl = account.AvatarUrl?.AbsoluteUri },
            repositories = repositories.Select(repository => new
            {
                id = repository.Id,
                fullName = repository.FullName,
                name = repository.Name,
                isPrivate = repository.IsPrivate,
                defaultBranch = repository.DefaultBranch,
                description = repository.Description,
                updatedAt = repository.UpdatedAt,
                cloneUrl = repository.CloneUrl.AbsoluteUri
            }).ToArray()
        });
    }
}
