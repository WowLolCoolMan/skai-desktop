# Windows candidate acceptance

Candidate evidence below refers to the documented artifact or test, not a release. SKAI-101 remains open. On 2026-12-16 the maintainer opened SKAI-201 and SKAI-301 for isolated implementation and testing. Live-device and final release acceptance remain separate.

| Area | Visual criterion | Workflow | Failure and recovery | Evidence |
| --- | --- | --- | --- | --- |
| Chat and Coding | One composer, aligned split tabs, readable compact activity | Send local chat, approve a tiny project edit, close editor and return to draft | Cancel and retry without duplicate turns or writes outside project | MOUNTED a browser fixture retained an unsaved edit across Editor close and reopen. This proves only the fixture, not a packaged Windows artifact. LIVE is blocked pending pinned Windows acceptance. |
| Voice and Companion | Clear recording and consent indicators | User starts local voice and stops playback | Denied microphone shows recovery without recording | FIXTURE evidence only; LIVE held pending authorization and device test. |
| Create | Visible output and download controls | Generate with supported local workflow and reopen saved output | Offline provider shows retry without regeneration | FIXTURE only; LIVE untested on candidate. |
| Marketplace and Installed | Readable filters and install review | Browse, inspect installed item and review action | Failed catalog request offers retry | FIXTURE only; live installation untested. |
| Projects and GitHub | Active project and permission errors visible | Open project and inspect repository list | 403 retains error and permits retry | FIXTURE only; authenticated live access untested. |
| Settings and profile | Footer reachable at compact width | Open Settings from another route and save preference | Failed save retains previous setting | MOUNTED route evidence only; native persistence untested. |

Release and Chat/Coding QA own pinned candidate acceptance. Companion/Voice and app-wide workflow lanes can proceed in isolated fixtures; no installed-profile or live-device changes are approved. Personal launcher targeting and live providers remain unverified. CI cannot establish the installed target.

## Windows release gate

- Record the exact source commit and tree, build or CI job, executable, Agent Host, complete package inventory, and renderer manifest hashes. The candidate must have clean provenance; fixture or renderer results transfer only when their artifact identity is proven.
- Run the native Windows accessibility smoke with both directions of Settings-to-Workbench theme transitions. Keep the 4.5:1 minimum for every covered frame and confirm the Windows toolbar foreground and background are synchronized. [The prior Windows smoke](https://github.com/WowLolCoolMan/skai-desktop/actions/runs/49662655282/job/152965184507) measured a failing 1.16:1 frame and stale native palette during the transition. This docs-only change does not fix that behavior.
- Record the check outcome and exact tested candidate. If the same-artifact native test fails, is unavailable, or was not run, Windows acceptance stays blocked. A documentation check, browser smoke, or successful build is not a substitute. Do not lower the threshold, omit native synchronization, or treat a passing run on a different artifact as approval.

## Beginner acceptance steps

Marketplace — Search for a supported item, open its details, review the source, size and requirements, then confirm installation in an approved disposable environment. Wait for the receipt. Select the installed item in its relevant workspace and perform a small supported action. Return to Installed, inspect the item and confirm uninstall where removal is supported. Check the receipt and refreshed list. On failure, inspect the error before retrying. Built-in or externally managed items may be unavailable for removal.

Voice — Open Settings and select an available local recognition and synthesis runtime. Review device permissions and start voice explicitly. Speak a short phrase, interrupt playback using Stop, then end the session. Confirm capture and queued speech stop. If setup or microphone permission is unavailable, show the reason and offer setup or retry. Device acceptance remains held under SKAI-201.

Verified means the named evidence passed for its recorded artifact and scope. Unavailable means the capability or required environment could not be used. Record the reason and owner for follow-up. Fixture results establish simulated behavior only.

## Profiler and Settings

For the Skai Profiler, place Settings left of the avatar, identity and status in the center, and Call or Hangup on the right. Show an unavailable state with a reason when calling cannot start. Use synthetic identity and status in screenshots and acceptance receipts. Keep private profile data local.

Verify Tab and Shift+Tab order, visible focus, Enter and Escape in Settings. Change a non-sensitive preference in a disposable profile, save, restart and verify the saved value. A failed save should retain the previous value and explain recovery. Check compact and wide layouts on the same pinned Windows build.

SKAI-301 is open for isolated work. Its remaining acceptance includes app-wide keyboard and compact layout coverage, reduced motion, and a maintainer walkthrough. Isolated work is not a substitute for that walkthrough. Preserve the previous verified candidate for rollback. Record Windows acceptance and candidate hashes before proposing a switch.
