# GitHub connection and repository workflow

Skai Desktop exposes credential-safe GitHub readiness and device-flow setup in
Settings → Integrations, plus a connection-gated repository browser in Projects.
Local Git review/commit/push remains available in Coding. Connected users can
explicitly clone a selected repository into a new local project; live-account
acceptance remains separate from this bounded implementation.

Skai Desktop connects directly to GitHub from the desktop app. The currently
implemented access token is kept in the operating system credential store;
refresh-token persistence and renewal remain a planned acceptance slice.
Repository browsing, cloning, and pushing happen only when the user asks for
them.

## Configure the app once

The application publisher needs to register a GitHub App, enable **Device flow**, and configure **Metadata: read-only** plus **Contents: read and write**. Do not request account-wide repository administration. GitHub's device authorization grant is intended for desktop clients; device flow must be enabled in the app settings. The desktop client uses the GitHub App's **Client ID** (not its App ID or client secret); IDs may contain punctuation such as the `Iv1.` prefix.

For development builds, enter the GitHub App public Client ID in Settings →
GitHub or provide `SKAI_DESKTOP_GITHUB_APP_CLIENT_ID` at process launch. The
client ID is not a secret; no GitHub private key or client secret belongs in
this desktop app. Users must install the GitHub App on the account or
organization and grant it access to the repositories they want to use.

The app requests offline_access so expiring GitHub App user tokens can be refreshed. The client ID must belong to a GitHub App with Device flow enabled.

## Current shipped workflow

1. Open Settings → Integrations and enter the GitHub App public Client ID. It is
   stored in ordinary settings because it is not a secret; no client secret is
   requested.
2. Click **Connect GitHub**. Skai starts device authorization in Agent Host,
   opens the approved GitHub verification URL, and shows the short user code.
   Polling stays in Agent Host; on success only the access token is written to
   protected OS credential storage. Canceling or a failed poll clears the local
   pending session.
3. Open Projects → GitHub repositories. When GitHub is not connected, the page
   explains the missing setup and provides a retry/open-Integrations action.
4. When a connection exists, the browser shows a bounded repository summary and
   offers **Open on GitHub** or **Clone as project**. For cloning, choose an
   existing destination parent folder. Agent Host re-resolves the selected
   repository through the authorized account, clones it with the host-side
   credential, saves a local project with the GitHub full name, and opens the
   Coding workspace. A running clone can be cancelled from the progress banner.
5. Use Coding for local Git review, commit, push, and pull-request workflows.
   The reviewed status and contents are fingerprinted; if the repository
   changes before confirmation, the push is rejected and the review must be
   reopened.

## Planned follow-up

Live device-flow consent/denial, refresh-token lifecycle, and the full
clone-as-project journey will be accepted only after consent, access-denial,
cancellation, partial-clone cleanup, destination conflict, retry, and
isolated-repository checks are available. Do not use a production repository as
a fixture.

The push action stages all changes Git sees in that repository, including untracked files not excluded by `.gitignore`. The review dialog shows changed paths, not a line-by-line diff. Review file contents and exclude local-only data before confirming. Commits are made locally before network push; if push fails, the local commit remains and the current branch can be retried after checking its status.

The flow follows GitHub's device-flow polling interval, expiry, `slow_down`, and optional `offline_access` refresh-token requirements. GitHub App user tokens use the app's fine-grained permissions and the user's own repository access; credentials are stored in OS-backed encrypted storage and are not written to ordinary settings. See GitHub's official documentation:

- https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app
- https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app
- https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app
