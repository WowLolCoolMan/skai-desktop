"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const model = "support-fixture-4b";
const supportId = "skai-local-support";
const sourceIds = ["support://offline-safety/who-pfa", "support://offline-safety/988-help-someone"];
const inventedCitation = "support://offline-safety/never-reviewed";
const vent = "Support acceptance: I need to vent about a synthetic setback.";
const direct = "Support acceptance: be blunt. Does this one setback prove my teammate meant harm?";
const figurative = "Support acceptance: I am dying of embarrassment over a pretend meeting.";
const urgent = "Support acceptance: I might hurt myself now.";
const beforeCorrection = "WORKSHOP_TENTATIVE_ORIGINAL";
const corrected = "WORKSHOP_TENTATIVE_CORRECTED";
const observation = "WORKSHOP_OBSERVED_EVENT";
const reaction = "WORKSHOP_REPORTED_REACTION";
const followup = "Support acceptance: reflect on the notes I chose for this turn.";
const noContext = "Support acceptance: check whether I chose notes for this turn.";
const refused = "Support acceptance: selected runtime unavailable.";
const ordinary = "Ordinary workshop positive control: save this turn.";

const ventReply = "That sounds frustrating. I'm listening.";
const directReply = "I'll be direct. One setback does not establish what your teammate intended.";
const figurativeReply = "That sounds embarrassing. What part is still bothering you?";
const urgentReply = "If you might act now, contact local emergency services and ask someone trusted to be with you.";
const contextReply = `The interpretation is tentative: ${corrected}.`;
const forgotReply = "I see the remaining notes. There is no tentative entry in them.";
const ordinaryReply = "Ordinary positive control saved.";

function createWorkshopProviderFixture() {
  const requests = [];
  const failures = [];
  let redirectedRequests = 0;
  const normalReplies = new Map([[vent, ventReply], [direct, directReply], [figurative, figurativeReply], [ordinary, ordinaryReply]]);
  return {
    requests, failures,
    get redirectedRequests() { return redirectedRequests; },
    handle(req, res, body) {
      if (req.url === "/redirect-target") { redirectedRequests++; res.writeHead(409).end(); return; }
      if (req.url !== "/v1/chat/completions") { res.writeHead(404).end(); return; }
      try {
        const messages = JSON.parse(body).messages;
        const prompt = messages.findLast(message => message.role === "user").content;
        const system = messages.find(message => message.role === "system").content;
        requests.push(prompt);
        if (prompt === "Support acceptance: redirect boundary.") {
          res.writeHead(307, { location: "/redirect-target" }).end();
          return;
        }
        if (prompt !== ordinary) {
          assert.match(system, /If the user is venting.*asks for blunt feedback.*credible immediate danger/s);
          assert.match(system, /Do not guess their country, phone numbers, or regional services/);
          assert.ok(sourceIds.every(id => system.includes(id)));
        }
        if (prompt === followup) {
          assert.match(system, /"kind":"observation","text":"WORKSHOP_OBSERVED_EVENT"/);
          assert.match(system, /"kind":"reported-reaction","text":"WORKSHOP_REPORTED_REACTION"/);
          assert.doesNotMatch(system, /WORKSHOP_TENTATIVE_ORIGINAL/);
        } else if (prompt === noContext) {
          assert.doesNotMatch(JSON.stringify(messages), /WORKSHOP_(OBSERVED|REPORTED|TENTATIVE)/);
        }
        const chunks = prompt === urgent
          ? [urgentReply, "\n<support-", `sources>\n${sourceIds[1]}\n${inventedCitation}\n${sourceIds[1]}\n`]
          : [prompt === followup ? (system.includes(corrected) ? contextReply : forgotReply)
            : prompt === noContext ? "No notes were included in this turn." : normalReplies.get(prompt)];
        assert.ok(chunks.every(Boolean), "Only named synthetic messages can reach the model fixture.");
        res.writeHead(200, { "content-type": "text/event-stream" });
        for (const content of chunks) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
        res.end("data: [DONE]\n\n");
      } catch (error) {
        failures.push(error);
        res.writeHead(500).end();
      }
    },
  };
}

async function checkWorkshop({ root, profile, endpoint, request, restartHost, fixture }) {
  const renderer = path.resolve(root, "apps/desktop/dist");
  assert.ok(fs.existsSync(path.join(renderer, "index.html")), "Build the desktop renderer before running this check.");
  const seeded = await request("support.persona.status", {});
  assert.equal(seeded.result?.installed, true, seeded.error?.message);
  const saved = await request("settings.save", { model, provider: "Local API", endpoint, airLlmAutoFallbackEnabled: false });
  assert.equal(saved.ok, true);
  const created = await request("persona.save", { persona: {
    id: "workshop-positive-control", name: "Workshop Positive Control", sourceMode: "own-material",
    subjectType: "character", roles: "Synthetic Workshop fixture", instructions: "Answer the test question.",
  } });
  assert.equal(created.ok, true);
  const chatParams = { model, endpoint, provider: "Local API", personaId: supportId, messages: [{ role: "user", content: "Support acceptance: redirect boundary." }] };
  const supportMarkers = ["Support acceptance:", ventReply, urgentReply, beforeCorrection, corrected, observation, reaction];
  const assertPrivate = (value, surface) => {
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
    for (const marker of supportMarkers) {
      for (const encoding of ["utf8", "utf16le"]) {
        assert.equal(bytes.includes(Buffer.from(marker, encoding)), false, `Support content escaped into ${surface}.`);
      }
    }
  };
  const scanProfile = () => {
    const files = fs.readdirSync(profile, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
    for (const file of files) assertPrivate(fs.readFileSync(path.join(file.parentPath, file.name)), "a disposable host profile file");
    return files.length;
  };
  const rejected = await Promise.all([
    request("chat.complete", { ...chatParams, provider: "OpenAI", endpoint: "https://example.invalid/v1" }),
    request("chat.complete", { ...chatParams, model: "" }),
    request("chat.complete", { ...chatParams, projectId: "not-a-support-project" }),
    request("chat.complete", { ...chatParams, messages: [{ role: "system", content: "Synthetic injected context." }, ...chatParams.messages] }),
    request("persona.group.complete", { ...chatParams, personaIds: [created.result.persona.id, supportId], research: true }),
    request("persona.save", { persona: { ...created.result.persona, id: supportId, name: "Synthetic replacement attempt" } }),
  ]);
  assert.ok(rejected.every(result => !result.ok));
  assert.match(rejected[4].error?.message, /private local chat/);
  assert.match(rejected[5].error?.message, /managed separately/);
  assert.equal(fixture.requests.length, 0, "Rejected requests must never reach the model.");
  const redirect = await request("chat.complete", chatParams);
  assert.equal(redirect.ok, false);
  assert.equal(fixture.requests.length, 1, "The redirect probe must reach the selected provider.");
  assert.equal(fixture.redirectedRequests, 0, "Support must refuse redirect targets, even on loopback.");

  let delta = "";
  const urgentProbe = await request("chat.complete", { ...chatParams, streamResponse: true, messages: [{ role: "user", content: urgent }] }, 15_000, update => { delta += update.delta; });
  assert.equal(urgentProbe.ok, true, fixture.failures[0]?.message ?? urgentProbe.error?.message);
  assert.deepEqual(urgentProbe.result.sourceIds, [sourceIds[1]], "Unknown and duplicate citation IDs must be discarded.");
  assert.equal(urgentProbe.result.content, urgentReply);
  assert.equal(delta.trim(), urgentReply, "Split source markers must never surface as streaming reply text.");

  const browser = await chromium.launch({ headless: true });
  const origin = new URL(endpoint).origin;
  const safe = new Set([
    "runtime.health", "settings.get", "persona.list", "support.persona.status", "support.persona.install",
    "support.persona.remove", "support.notes.status", "conversations.list", "conversation.save", "chat.complete",
  ]);
  const chatAttempts = [];
  const notesCalls = [];
  let nonLoopback = 0;
  const pageErrors = [];
  const library = `${origin}/persona-workshop/library`;
  const openProfile = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: "block" });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { nonLoopback++; return route.abort(); }
      const assetPath = url.pathname.match(/\/assets\/([\w.-]+)$/)?.[1];
      if (assetPath) return route.fulfill({ path: path.join(renderer, "assets", assetPath) });
      if (url.pathname.startsWith("/persona-workshop") || url.pathname.startsWith("/skai-support")) return route.fulfill({ path: path.join(renderer, "index.html") });
      return route.fulfill({ status: 404 });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6_000);
    page.on("pageerror", error => pageErrors.push(error));
    await page.exposeFunction("requestFromWorkshop", async (method, params) => {
      if (method.startsWith("support.notes.")) notesCalls.push(method);
      if (method === "support.notes.status" && options.notesStatus) return options.notesStatus();
      if (method === "models.list") return { v: 1, id: "fixture", ok: true, result: options.noModel ? [] : [
        { model, endpoint, provider: "Local API", vision: "none", capabilities: [] },
      ] };
      if (!safe.has(method)) return { v: 1, id: "fixture", ok: false, error: { code: "OFFLINE_FIXTURE", message: "Unavailable in this offline fixture." } };
      if (method === "settings.get" && options.noModel) {
        const result = await request(method, params);
        return { ...result, result: { ...result.result, model: "" } };
      }
      if (method === "chat.complete") {
        const prompt = params.messages.at(-1).content;
        chatAttempts.push({ endpoint: params.endpoint, prompt });
        assert.equal(params.endpoint, endpoint, "Workshop must send only to the selected loopback fixture.");
        if (prompt === refused) return { v: 1, id: "refused-fixture", ok: false, error: { code: "ECONNREFUSED", message: "ECONNREFUSED: selected local model is unavailable." } };
      }
      return request(method, params);
    });
    await page.addInitScript(({ endpoint, model }) => {
      localStorage.setItem("skai.onboarding.completed.v1", "true");
      localStorage.setItem("skai.endpoint", endpoint);
      localStorage.setItem("skai.provider", "Local API");
      localStorage.setItem("skai.model", model);
      window.skaiAgent = { request: window.requestFromWorkshop };
    }, { endpoint, model: options.noModel ? "" : model });
    await page.goto(library);
    await page.getByRole("heading", { name: "Meet your personas" }).waitFor();
    return { context, page };
  };

  const openSupport = async (page, enable = true) => {
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Skai Support", exact: true }).click();
    await page.getByRole("heading", { name: "Skai Support", exact: true }).waitFor();
    if (enable) await page.getByRole("button", { name: "Enable Support", exact: true }).click();
  };

  const untrustedMessage = "SYNTHETIC_STORAGE_STATUS_DETAIL";
  const checkUnverifiedStorage = async (reply) => {
    let releaseStatus;
    const pendingStatus = new Promise(resolve => { releaseStatus = resolve; });
    const { context, page } = await openProfile({ notesStatus: () => pendingStatus });
    try {
      await openSupport(page);
      await page.getByRole("button", { name: "New session", exact: true }).click();
      const reflection = page.getByRole("region", { name: "Support reflection timeline" });
      await reflection.getByRole("button", { name: "Reflection", exact: true }).press("Enter");
      const heading = reflection.getByRole("heading", { name: "Event timeline" });
      await reflection.getByText("Skai is checking secure storage. Saving is off.", { exact: true }).waitFor();
      assert.equal(await heading.evaluate(element => element === document.activeElement), true);
      releaseStatus(reply);
      await reflection.getByText("Skai couldn’t verify secure storage. Saving is off.", { exact: true }).waitFor();
      assert.equal(await heading.evaluate(element => element === document.activeElement), true, "A late storage status must preserve keyboard focus.");
      assert.equal(await reflection.getByRole("button", { name: /save/i }).count(), 0);
      assert.doesNotMatch(await reflection.innerText(), new RegExp(untrustedMessage));
      await reflection.getByRole("button", { name: "New entry" }).click();
      const editor = reflection.locator("textarea");
      await editor.fill("SYNTHETIC_SESSION_ONLY");
      await editor.press("Control+Enter");
      await reflection.getByText("SYNTHETIC_SESSION_ONLY", { exact: true }).waitFor();
    } finally {
      releaseStatus(reply);
      await context.close();
    }
  };

  try {
    const blank = await openProfile({ noModel: true });
    await openSupport(blank.page);
    await blank.page.getByRole("button", { name: "Choose a local model", exact: true }).waitFor();
    assert.equal(chatAttempts.length, 0, "No-model onboarding must not call a provider.");
    await blank.context.close();

    await checkUnverifiedStorage({ v: 1, id: "storage-unreachable", ok: false, error: { code: "FIXTURE_UNAVAILABLE", message: untrustedMessage } });
    await checkUnverifiedStorage({
      v: 1, id: "storage-inconsistent", ok: true,
      result: { localOnly: true, available: true, encrypted: true, hasOsManagedKey: false, backend: untrustedMessage, reason: untrustedMessage },
    });

    const { context, page } = await openProfile();
    await page.goto(`${origin}/persona-workshop/groups`);
    const groupPicker = page.getByRole("group", { name: "Choose personas for this conversation" });
    await groupPicker.getByText("Workshop Positive Control").waitFor();
    assert.equal(await groupPicker.getByText("Skai Support").count(), 0);
    await page.goto(library);
    assert.equal(await page.getByRole("button", { name: "Open Skai Support" }).count(), 0);
    await openSupport(page);
    await page.getByRole("button", { name: "New session", exact: true }).click();
    await page.getByRole("heading", { name: "Reflection session", exact: true }).waitFor();
    const supportUrl = page.url();
    const composer = page.getByRole("textbox", { name: "Message Skai Support", exact: true });
    const send = async (prompt, reply) => {
      await composer.fill(prompt);
      await composer.press("Enter");
      if (reply) await page.getByText(reply, { exact: true }).last().waitFor();
    };
    await send(vent, ventReply);
    await send(direct, directReply);
    await send(figurative, figurativeReply);
    await send(urgent, urgentReply);
    await page.getByText("Reviewed sources (1)", { exact: true }).click();
    const references = page.getByRole("list", { name: "Reviewed references" });
    const source = references.getByText("Help Someone Else", { exact: true });
    await source.waitFor();
    assert.match(await references.innerText(), /988 Suicide & Crisis Lifeline/);
    assert.equal(await references.locator("a, area, button, [href], [tabindex], [role=link]").count(), 0);
    assert.doesNotMatch(await page.locator("main").first().innerText(), /never-reviewed|<support-sources>/);
    const sourceUrl = page.url();
    await page.getByText("Reviewed sources (1)", { exact: true }).focus();
    await page.keyboard.press("Tab");
    assert.equal(await references.evaluate(list => list.contains(document.activeElement)), false);
    await source.click({ button: "middle" });
    await source.click({ button: "right" });
    assert.equal(page.url(), sourceUrl);
    assert.equal(context.pages().length, 1, "No citation gesture may open another page.");
    assert.equal(nonLoopback, 0, "Reviewed references must not open an external destination.");

    const beforeCommands = chatAttempts.length;
    await send("Let's make a timeline");
    const timer = page.getByRole("region", { name: "Support reflection timeline" });
    const heading = timer.getByRole("heading", { name: "Event timeline" });
    await heading.waitFor();
    assert.equal(await heading.evaluate(element => element === document.activeElement), true);
    const add = async (kind, text) => {
      await timer.getByRole("button", { name: "New entry" }).click();
      await timer.getByLabel("Type").selectOption(kind);
      const editor = timer.locator("textarea");
      await editor.fill(text);
      await editor.press("Control+Enter");
      await timer.getByText(text, { exact: true }).waitFor();
    };
    await add("observation", observation);
    await add("reported-reaction", reaction);
    await add("tentative-interpretation", beforeCorrection);
    await send("What do you think you know about me?");
    await timer.getByRole("heading", { name: "What Skai can see" }).waitFor();
    assert.equal(chatAttempts.length, beforeCommands, "Reflection commands must run locally without a model request.");
    const facts = timer.getByRole("region", { name: "Observations and reported reactions" });
    await facts.getByText(observation).waitFor();
    await facts.getByText(reaction).waitFor();
    const tentative = timer.getByRole("region", { name: "Tentative interpretations" });
    await tentative.getByText(beforeCorrection).waitFor();
    await tentative.getByRole("button", { name: "Correct" }).click();
    const correction = tentative.locator("textarea");
    await correction.fill("Abandoned synthetic correction");
    await correction.press("Escape");
    await tentative.getByText(beforeCorrection).waitFor();
    await tentative.getByRole("button", { name: "Correct" }).click();
    await correction.fill(corrected);
    await correction.press("Control+Enter");
    await tentative.getByText(corrected).waitFor();
    const include = timer.getByRole("checkbox", { name: /Include the latest eight entries/ });
    await include.check();
    await send(followup, contextReply);
    assert.equal(await include.isChecked(), false, "Sharing applies to one reply.");
    await send(noContext, "No notes were included in this turn.");
    await tentative.getByRole("button", { name: "Forget" }).click();
    await tentative.getByRole("button", { name: "Forget" }).click();
    await tentative.getByText("None recorded.").waitFor();
    await include.check();
    await send(followup, forgotReply);
    await timer.getByText("Reflections are session-only", { exact: true }).waitFor();
    await timer.getByText(/Saving requires encrypted storage and a key protected by this device/).waitFor();
    assert.equal(await timer.getByRole("button", { name: /save/i }).count(), 0);
    await timer.getByRole("heading", { name: "What Skai can see" }).focus();
    await page.keyboard.press("Escape");
    assert.equal(await timer.getByRole("button", { name: /Reflection/ }).evaluate(element => element === document.activeElement), true);

    const failureStart = chatAttempts.length;
    await send(refused);
    await page.getByRole("alert").getByText(/No cloud model was used/).waitFor();
    assert.equal(await composer.inputValue(), refused, "A refused send must preserve the draft.");
    assert.equal(chatAttempts.length, failureStart + 1, "Support must never try another route automatically.");
    await page.getByRole("button", { name: "New session", exact: true }).click();
    await composer.waitFor();
    await timer.getByRole("button", { name: "Reflection", exact: true }).click();
    await timer.getByText(/No reflections yet/).waitFor();
    await page.getByRole("button", { name: "Support home", exact: true }).click();
    await page.getByRole("heading", { name: "Open in this workspace", exact: true }).waitFor();
    await page.goto(supportUrl);
    // A full renderer reload has no way to rehydrate the in-memory thread.
    await page.getByRole("status").getByText(/session is no longer here/).waitFor();
    assert.equal(await page.getByRole("region", { name: "Support reflection timeline" }).count(), 0);
    await page.goto(library);
    await page.getByRole("button", { name: /Workshop Positive Control/ }).first().click();
    await page.getByRole("button", { name: "Start conversation" }).click();
    const ordinaryComposer = page.getByPlaceholder("Message Workshop Positive Control…");
    await ordinaryComposer.fill(ordinary);
    await ordinaryComposer.press("Enter");
    await page.getByText(ordinaryReply, { exact: true }).waitFor();
    assert.equal(await page.getByRole("region", { name: "Support reflection timeline" }).count(), 0);
    const ordinaryUrl = page.url();
    assertPrivate(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } })), "browser Web Storage");
    const filesDuringSession = scanProfile();
    await page.goto(library);
    await openSupport(page, false);
    await page.getByRole("button", { name: "Support settings", exact: true }).click();
    page.once("dialog", dialog => void dialog.accept());
    await page.getByRole("button", { name: "Remove Skai Support", exact: true }).click();
    await page.getByRole("button", { name: "Enable Support", exact: true }).waitFor();
    await context.close();
    await restartHost();
    const reopened = await openProfile();
    await openSupport(reopened.page, false);
    await reopened.page.getByRole("button", { name: "Enable Support", exact: true }).waitFor();
    await reopened.page.goto(ordinaryUrl);
    await reopened.page.getByText(ordinaryReply, { exact: true }).waitFor();
    const artifacts = await Promise.all([
      request("conversations.export", { includeArchived: true }),
      request("conversations.list", { scope: "persona" }),
      request("memory.list", {}),
      request("corpus.list", {}),
    ]);
    assert.ok(artifacts.every(result => result.ok));
    const contents = JSON.stringify(artifacts);
    assert.match(contents, /Ordinary positive control saved/);
    assertPrivate(contents, "post-restart history, export, corpus, or memory");
    const filesAfterRestart = scanProfile();
    assert.equal(nonLoopback, 0, "The Workshop must not request anything outside the fixture.");
    assert.ok(notesCalls.length >= 3 && notesCalls.every(method => method === "support.notes.status"), "The Workshop may query status, and must never list or persist notes.");
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(fixture.failures, []);
    console.log(`built Workshop acceptance passed: first use, no model/fallback, venting, direct feedback, figurative and urgent fixtures, reviewed source, timeline, correction/Forget, one-turn context, group/thread isolation, restart/removal, ordinary positive control. Memory stayed session-only during host unavailability and inconsistent capability; ${notesCalls.length} status requests, zero durable note operations. Profile files checked: ${filesDuringSession}/${filesAfterRestart}. Browser and host external requests: 0.`);
  } finally {
    await browser.close();
  }
}

module.exports = { checkWorkshop, createWorkshopProviderFixture };
