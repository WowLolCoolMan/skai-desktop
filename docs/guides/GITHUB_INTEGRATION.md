# GitHub connection and repository workflow

Skai Desktop currently exposes credential-safe GitHub readiness in Settings →
Integrations and a read-only, connection-gated repository browser in Projects.
Local Git review/commit/push remains available in Coding. Device-flow sign-in
and clone-as-project are planned follow-up slices; this guide describes the
target contract without implying those UI paths are shipped.

Skai Desktop connects directly to GitHub from the desktop app. The GitHub access and refresh tokens are kept in the operating system credential store. Repository browsing, cloning, and pushing happen only when the user asks for them.

## Configure the app once

The application publisher needs to register a GitHub App, enable **Device flow**, and configure **Metadata: read-only** plus **Contents: read and write**. Do not request account-wide repository administration. GitHub's device authorization grant is intended for desktop clients; device flow must be enabled in the app settings. The desktop client uses the GitHub App's **Client ID** (not its App ID or client secret); IDs may contain punctuation such as the `Iv1.` prefix.

For development builds, enter the GitHub App public Client ID in Settings →
GitHub or provide `SKAI_DESKTOP_GITHUB_APP_CLIENT_ID` at process launch. The
client ID is not a secret; no GitHub private key or client secret belongs in
this desktop app. Users must install the GitHub App on the account or
organization and grant it access to the repositories they want to use.

The app requests offline_access so expiring GitHub App user tokens can be refreshed. The client ID must belong to a GitHub App with Device flow enabled.

## Current shipped workflow

1. Open Settings → Integrations and review the GitHub readiness row. It never
   exposes a token to the renderer.
2. Open Projects → GitHub repositories. When GitHub is not connected, the page
   explains the missing setup and provides a retry/open-Integrations action.
3. When a connection exists, the browser can show a bounded repository summary
   and open the repository on GitHub. It is intentionally read-only for now;
   cloning and adding a repository as a local project are not yet available.
4. Use Coding for local Git review, commit, push, and pull-request workflows.
   The reviewed status and contents are fingerprinted; if the repository
   changes before confirmation, the push is rejected and the review must be
   reopened.

## Planned follow-up

Device-flow sign-in and clone-as-project will be added only after consent,
access-denial, cancellation, conflict, retry, and isolated-repository
acceptance checks are available. Do not use a production repository as a
fixture.

The push action stages all changes Git sees in that repository, including untracked files not excluded by `.gitignore`. The review dialog shows changed paths, not a line-by-line diff. Review file contents and exclude local-only data before confirming. Commits are made locally before network push; if push fails, the local commit remains and the current branch can be retried after checking its status.

The flow follows GitHub's device-flow polling interval, expiry, `slow_down`, and optional `offline_access` refresh-token requirements. GitHub App user tokens use the app's fine-grained permissions and the user's own repository access; credentials are stored in OS-backed encrypted storage and are not written to ordinary settings. See GitHub's official documentation:

- https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app
- https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app
- https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app
