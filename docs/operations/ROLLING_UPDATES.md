# In-app updates

Packaged Windows x64 (per-user NSIS) and Linux x64 (AppImage) builds use
`electron-updater` with the public GitHub Releases feed. The release workflow
must attach the generated `latest.yml` / `latest-linux.yml` metadata and the
matching installer / AppImage to the same immutable release.

Automatic checks and background downloads are enabled by default. Users can
turn them off in **Settings → Updates**; a manual check remains available.
Skai displays download progress, supports cancelling an active download, lets
users defer installation, and restarts only after they choose **Restart to
update**. `electron-updater` validates the download against the SHA-512 digest
in the release metadata before staging. The legacy client retrieves
metadata over GitHub HTTPS but does not independently verify a release metadata
signature. A checksum from that metadata verifies bytes, not the publisher's
authorization of the update. Windows production binaries and installers require Authenticode
signing in the release workflow. Linux release artifacts are accompanied by
detached GPG signatures and checksums; the app's updater does not currently
verify those detached signatures itself.

On Linux AppImage installs, Skai preserves one local copy of the currently
running image before installing a downloaded update. **Settings → Updates**
offers **Revert to previous version** while that copy matches the running
version and the saved update record. Reverting restores the prior image at its
original launch path and starts it; the newer image remains available. The
rollback copy and manifest stay in the local install/profile locations and are
not uploaded. If Skai cannot find or preserve the running AppImage, it fails
closed and leaves the current version running. This recovery action is
AppImage-specific; Windows NSIS rollback remains governed by installer policy.

### Signed cutover from the public unsigned test release

v0.1.6 is an unsigned testing baseline. A higher version whose bytes match a checksum from the same feed may be technically installable, but that does not prove an authenticated migration. Use an independently verified signed bootstrap that keeps the test profile intact and embeds trust for signed update metadata. Then test an actual in-app update to a second, strictly newer signed release. The old public artifact and its metadata must remain immutable. An unlaunched portable build, a rebuilt historical tag, or a locally faked feed cannot substitute for exact baseline and target evidence.

Validate the installed client’s exact metadata and differential-update format, stable-channel and version rules, Windows publisher/timestamp and Linux signing, signed-feed rejection and retry, and explicit restart before replacement. Prove clean and returning installs, an opted-out profile, offline or interrupted downloads, and recovery without losing data. On Windows validate a supported recovery installer rather than claiming an in-app rollback; test AppImage rollback on native Linux. Do not extend this result to portable archives, macOS, or other package types.

### Windows signed-feed acceptance record

Keep the synthetic loopback smoke as a fast check of the update flow. Its
baseline is rebuilt from the candidate payload with different version metadata;
it does not demonstrate publisher trust or recovery, even in a signing-enabled
workflow. Until the following evidence exists, report signed lifecycle as
**NOT RUN**, independently of the loopback result.

| Gate | What to record from a disposable Windows guest |
| --- | --- |
| Exact signed inputs | Source commit, build run and attempt, version, SHA-256, validated Authenticode publisher and timestamp for the signed bootstrap, strictly newer candidate and supported recovery installer. Match the approved publisher identity from a source independent of the feed. |
| Bootstrap install | Record a clean first run and a separate returning install using a throwaway unsigned-test profile. Verify a non-sensitive profile marker and installed version. |
| Staging upgrade | Use a separate authenticated staging endpoint with production-equivalent signed metadata and payload checks. Verify automatic opt-out and manual check, staged download, explicit restart, new running version and a preserved marker. Do not change the public feed. |
| Rejection and retry | In separate runs, reject bad metadata authentication, bad payload bytes or the wrong publisher. On interruption or rejection, verify the running version and marker are unchanged; verify retry with the authentic update. |
| Windows recovery | Use the supported, independently verified recovery installer and observe the expected version relaunch with the marker intact. Record the supported return-to-current path. This is not an in-app rollback claim. |

Record observed results against the exact artifacts, not only a workflow
conclusion. If signing, staging or the recovery installer is absent, name the
missing prerequisite and leave the gate open.

Updates are disabled for development runs and unsupported platforms. See the
[release guide](RELEASING.md) for artifact names, workflow gates, and acceptance
requirements. Keep published tags and their update metadata immutable.
