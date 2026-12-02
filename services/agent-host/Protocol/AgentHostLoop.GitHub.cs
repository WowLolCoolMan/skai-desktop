using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Services;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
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
