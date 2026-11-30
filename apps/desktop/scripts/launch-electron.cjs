// Launch Electron with the Linux display backend decided up front.
//
// Chromium chooses X11 vs Wayland before main.cjs runs, so the choice has to be
// a command-line flag. main.cjs can relaunch itself with the flag, but under
// `concurrently -k` (npm run dev) the exiting first process would tear down the
// dev server, so the npm scripts go through this launcher instead.
const { execFileSync, spawn } = require("node:child_process");
const path = require("node:path");
const { resolveDisplayBackend } = require("../electron/linux-windowing.cjs");

const desktopRoot = path.resolve(__dirname, "..");
const electronBinary = require("electron");
const requestedArgs = process.argv.slice(2);
const useDevServer = requestedArgs.includes("--dev");
const extraArgs = requestedArgs.filter((argument) => argument !== "--dev");
const decision = resolveDisplayBackend({ argv: extraArgs });
const args = [".", ...extraArgs];
if (decision.switchValue) args.push(`--ozone-platform=${decision.switchValue}`);
const childEnv = { ...process.env };
if (useDevServer) childEnv.SKAI_DESKTOP_RENDERER_URL ??= "http://127.0.0.1:5173";

let missingAppContainerReadAccess = false;
if (process.platform === "win32") {
  const electronDist = path.dirname(electronBinary);
  try {
    const acl = execFileSync("icacls.exe", [electronDist], { encoding: "utf8", windowsHide: true });
    missingAppContainerReadAccess = !acl.includes("S-1-15-2-1");
  } catch {
    // The preflight is diagnostic only; Electron remains responsible for the
    // definitive launch result.
  }
}

// Electron creates the visible app window itself. Hiding the spawned Windows
// GUI process at process startup can leave BrowserWindow without an OS-visible
// top-level window even after Electron's ready-to-show event.
const child = spawn(electronBinary, args, { cwd: desktopRoot, env: childEnv, stdio: "inherit" });

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => { if (!child.killed) child.kill(signal); });
}
child.on("error", (error) => {
  console.error(`Unable to start Electron: ${error.message}`);
  if (missingAppContainerReadAccess) {
    const electronDist = path.dirname(electronBinary);
    console.error("The Electron folder also lacks the AppContainer read rule; this can block launch on some Windows configurations.");
    console.error(`Repair with: icacls "${electronDist}" /grant *S-1-15-2-1:(OI)(CI)(RX) /T`);
  }
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  if (code === 2147483651 && missingAppContainerReadAccess) {
    const electronDist = path.dirname(electronBinary);
    console.error("Electron terminated during native Windows startup and the AppContainer read rule is missing.");
    console.error(`Repair with: icacls "${electronDist}" /grant *S-1-15-2-1:(OI)(CI)(RX) /T`);
  }
  process.exitCode = signal ? 1 : code ?? 1;
});
