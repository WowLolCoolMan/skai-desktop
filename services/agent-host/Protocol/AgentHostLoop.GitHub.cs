using SkaiDesktop.Core.Infrastructure;
using SkaiDesktop.Core.Models;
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

    private static AgentResponse StartGitHubClone(AgentRequest request)
    {
        var repositoryId = OptionalLong(request, "repositoryId");
        if (repositoryId is null or <= 0) throw new InvalidOperationException("Choose a GitHub repository before cloning.");
        var destinationParent = Path.GetFullPath(RequiredBoundedString(request, "destinationParent", 4_096));
        if (!Directory.Exists(destinationParent)) throw new DirectoryNotFoundException("Choose an existing destination folder for the cloned project.");
        var accessToken = CreateGitHubCredentialStore().ReadAsync().GetAwaiter().GetResult();
        if (string.IsNullOrWhiteSpace(accessToken)) throw new InvalidOperationException("Connect GitHub before cloning a repository.");
        var operation = new GitHubCloneOperation(Guid.NewGuid().ToString("N"), repositoryId.Value, new CancellationTokenSource());
        lock (GitHubClonesGate)
        {
            if (GitHubClones.Values.Any(item => item.RepositoryId == operation.RepositoryId && item.State == "running"))
                throw new InvalidOperationException("This repository is already being cloned.");
            GitHubClones[operation.Id] = operation;
        }
        _ = Task.Run(async () =>
        {
            try
            {
                operation.AddProgress("Checking repository access…");
                var repository = (await new GitHubApiClient().ListRepositoriesAsync(accessToken, operation.Cancellation.Token).ConfigureAwait(false))
                    .SingleOrDefault(item => item.Id == operation.RepositoryId)
                    ?? throw new KeyNotFoundException("The selected GitHub repository is no longer available to this account.");
                if (repository.Name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || repository.Name is "." or ".." || !string.Equals(Path.GetFileName(repository.Name), repository.Name, StringComparison.Ordinal))
                    throw new InvalidOperationException("GitHub returned an unsafe repository name. The clone was stopped.");
                var destination = Path.GetFullPath(Path.Combine(destinationParent, repository.Name));
                if (!destination.StartsWith(destinationParent.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidOperationException("The clone destination is outside the selected folder.");
                operation.AddProgress($"Cloning {repository.FullName}…");
                var clonedPath = await new GitHubWorkspaceService().CloneAsync(repository, destination, accessToken, operation.Cancellation.Token).ConfigureAwait(false);
                var project = new LocalProject
                {
                    Name = repository.Name,
                    GitHubRepository = repository.FullName,
                    FolderPaths = [clonedPath],
                    UpdatedAt = DateTimeOffset.UtcNow,
                };
                lock (ProjectAccessGate)
                {
                    var projects = CreateProjectStore().Load();
                    if (projects.Any(item => item.FolderPaths.Any(folder => string.Equals(Path.GetFullPath(folder), clonedPath, OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal))))
                        throw new InvalidOperationException("This folder is already connected to a Skai project.");
                    projects.Add(project);
                    CreateProjectStore().Save(projects);
                }
                AppendPermissionAuditEvent(project.Id, project.Name, "permission.github.repository.clone", new Dictionary<string, string>(StringComparer.Ordinal)
                {
                    ["repository"] = repository.FullName,
                    ["resource"] = clonedPath,
                    ["scope"] = "user-approved GitHub repository clone",
                });
                operation.AddProgress("Project saved. Opening the Coding workspace…");
                operation.Complete(repository.FullName, project.Id, project.Name, clonedPath);
            }
            catch (OperationCanceledException) when (operation.Cancellation.IsCancellationRequested) { operation.Cancelled(); }
            catch (Exception error) { operation.Fail(error.Message); }
        });
        return GitHubCloneResponse(request, operation);
    }

    private static AgentResponse GetGitHubCloneStatus(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        lock (GitHubClonesGate)
            return GitHubClones.TryGetValue(id, out var operation)
                ? GitHubCloneResponse(request, operation)
                : throw new KeyNotFoundException("The GitHub clone operation no longer exists.");
    }

    private static AgentResponse CancelGitHubClone(AgentRequest request)
    {
        var id = RequiredBoundedString(request, "id", 64);
        lock (GitHubClonesGate)
        {
            if (!GitHubClones.TryGetValue(id, out var operation)) throw new KeyNotFoundException("The GitHub clone operation no longer exists.");
            operation.Cancellation.Cancel();
            return GitHubCloneResponse(request, operation);
        }
    }

    private static AgentResponse GitHubCloneResponse(AgentRequest request, GitHubCloneOperation operation) => new(ProtocolVersion, request.Id, true, new
    {
        id = operation.Id,
        repositoryId = operation.RepositoryId,
        repository = operation.Repository,
        status = operation.State,
        projectId = operation.ProjectId,
        projectName = operation.ProjectName,
        folderPath = operation.FolderPath,
        progress = operation.Progress.ToArray(),
        error = operation.Error,
    });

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
