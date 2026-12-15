# Windows candidate acceptance

Candidate evidence below refers to the documented artifact or test, not a release. SKAI-101 remains open. SKAI-201 and SKAI-301 require separate authorization.

| Area | Visual criterion | Workflow | Failure and recovery | Evidence |
| --- | --- | --- | --- | --- |
| Chat and Coding | One composer, aligned split tabs, readable compact activity | Send local chat, approve a tiny project edit, close editor and return to draft | Cancel and retry without duplicate turns or writes outside project | MOUNTED a separate browser fixture rendered candidate be191dd8 and retained an unsaved edit across Editor close and reopen; [Coding draft #44](https://github.com/WowLolCoolMan/skai-desktop/pull/44) mock routing and CI passed. LIVE blocked pending pinned Windows acceptance. Newest Coding patch remains isolated evidence. |
| Voice and Companion | Clear recording and consent indicators | User starts local voice and stops playback | Denied microphone shows recovery without recording | FIXTURE evidence only; LIVE held pending authorization and device test. |
| Create | Visible output and download controls | Generate with supported local workflow and reopen saved output | Offline provider shows retry without regeneration | FIXTURE only; LIVE untested on candidate. |
| Marketplace and Installed | Readable filters and install review | Browse, inspect installed item and review action | Failed catalog request offers retry | FIXTURE only; live installation untested. |
| Projects and GitHub | Active project and permission errors visible | Open project and inspect repository list | 403 retains error and permits retry | FIXTURE only; authenticated live access untested. |
| Settings and profile | Footer reachable at compact width | Open Settings from another route and save preference | Failed save retains previous setting | MOUNTED route evidence only; native persistence untested. |

Release and Chat/Coding QA own pinned candidate acceptance. Other lanes remain held pending maintainer authorization. Personal launcher targeting and live providers remain unverified. CI cannot establish the installed target.

## Beginner acceptance steps

Marketplace — Search for a supported item, open its details, review the source, size and requirements, then confirm installation in an approved disposable environment. Wait for the receipt. Select the installed item in its relevant workspace and perform a small supported action. Return to Installed, inspect the item and confirm uninstall where removal is supported. Check the receipt and refreshed list. On failure, inspect the error before retrying. Built-in or externally managed items may be unavailable for removal.

Voice — Open Settings and select an available local recognition and synthesis runtime. Review device permissions and start voice explicitly. Speak a short phrase, interrupt playback using Stop, then end the session. Confirm capture and queued speech stop. If setup or microphone permission is unavailable, show the reason and offer setup or retry. Device acceptance remains held under SKAI-201.

Verified means the named evidence passed for its recorded artifact and scope. Unavailable means the capability or required environment could not be used. Record the reason and owner for follow-up. Fixture results establish simulated behavior only.

## Profiler and Settings

For the Skai Profiler, place Settings left of the avatar, identity and status in the center, and Call or Hangup on the right. Show an unavailable state with a reason when calling cannot start. Use synthetic identity and status in screenshots and acceptance receipts. Keep private profile data local.

Verify Tab and Shift+Tab order, visible focus, Enter and Escape in Settings. Change a non-sensitive preference in a disposable profile, save, restart and verify the saved value. A failed save should retain the previous value and explain recovery. Check compact and wide layouts on the same pinned Windows build.

SKAI-301 remains held. Its remaining work includes app-wide keyboard and compact layout coverage, reduced motion, and a maintainer walkthrough. The maintainer records review and explicitly authorizes SKAI-301 before implementation. Preserve the previous verified candidate for rollback. Record Windows acceptance and candidate hashes before proposing a switch.
