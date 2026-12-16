import { marketplaceShortcut } from "../../app/viewShortcut";
import { rememberVoiceReturn } from "../../app/voiceReturn";
import { formatMemory, marketplaceMemory } from "./marketplaceStarter";
import { VoicePackageReview } from "./VoicePackageReview";
import { readVoiceSetupLink, voiceSetupLinkKey } from "./voiceSetup";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { countExactInventory, inventoryRouteKey } from "../../services/localRouteEvidence";
import { isLocalEndpoint } from "../../services/localOnly";
import { useLocalRouteReadFence } from "../../services/useLocalRouteReadFence";
import {
  Button,
  EmptyState,
  StatusBadge,
} from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";
import "./pluginsMcpHealth.css";
import "./MarketplaceReference.css";
import type { Model, Route } from "../../app/types";
import type { LocalCapacitySnapshot } from "../../../shared/contracts";
import { MarketplacePage } from "./MarketplacePage";
import type { BenchmarkMeasurement } from "./benchmarkPresentation";
import { McpConnectionsPanel } from "./McpConnectionsPanel";
import { MarketplaceCatalogBrowser } from "./MarketplaceCatalogBrowser";
import { BuiltInSkillsCatalog } from "./BuiltInSkillsCatalog";
import { request } from "./marketplaceRequest";
import {
  createMarketplaceEntries,
  filterMarketplaceEntries,
  groupMarketplaceEntries,
  type MarketplaceCatalogSection,
  type Skill,
  type Tool,
  type CuratedCatalogEntry,
  type InternetMarketplaceItem,
  type MarketplaceEntry,
} from "./marketplaceEntries";
import { useMarketplaceMcp, type McpConnection, type McpTool } from "./useMarketplaceMcp";
import { refreshInstalledVoiceModels } from "../../services/nativeTts";
export { VoiceWorkbench } from "./VoiceWorkbench";

type MarketplaceReadResponse = Awaited<ReturnType<typeof request>>;
type InternetCategory = "all" | "llm" | "image" | "voice" | "video" | "3d" | "skills" | "tools" | "mcp";
type InternetResultCache = { fetchedAt: number; page: number; hasMore: boolean; items: InternetMarketplaceItem[]; warning: string | null };
const marketplaceReadInflight = new Map<string, Promise<MarketplaceReadResponse>>();

// Marketplace aliases can mount/unmount rapidly while the workspace matrix
// changes routes or viewport sizes. Share identical read requests while one
// is still in flight so an abandoned page cannot queue duplicate Agent Host
// work behind the next page.
function sharedMarketplaceRead(key: string, method: string, params?: Record<string, unknown>) {
  const existing = marketplaceReadInflight.get(key);
  if (existing) return existing;
  const pending = request(method, params).finally(() => {
    if (marketplaceReadInflight.get(key) === pending) marketplaceReadInflight.delete(key);
  });
  marketplaceReadInflight.set(key, pending);
  return pending;
}

function internetSearchKey(category: InternetCategory, query: string) {
  return `${category}|${query.trim().toLocaleLowerCase()}`;
}

export function PluginsPage({
  runtimeProvider = "Ollama",
  runtimeEndpoint = "http://localhost:11434/v1",
  onNavigate,
  onSelectAirLlmModel,
  onImageChange,
  onImportWorkflow,
  benchmarkByKey,
  onReturnToChatSetup,
}: {
  runtimeProvider?: string;
  runtimeEndpoint?: string;
  onNavigate?: (route: Route) => void;
  onSelectAirLlmModel?: (model: Model) => void;
  onImageChange?: (key: "endpoint" | "prompt" | "workflow" | "threeDWorkflow" | "provider", value: string) => void;
  onImportWorkflow?: () => Promise<{ name: string; workflow: string } | null>;
  benchmarkByKey?: Record<string, BenchmarkMeasurement>;
  onReturnToChatSetup?: () => void;
} = {}) {
  const [voiceSetupLink] = useState(() => {
    try { return readVoiceSetupLink(sessionStorage.getItem(voiceSetupLinkKey)); } catch { return null; }
  });
  const [view, setView] = useState<"discover" | "catalog" | "models" | "imageModels" | "imageWorkflows" | "voices" | "updates">(voiceSetupLink === "llm" || onReturnToChatSetup ? "models" : voiceSetupLink ? "voices" : "discover");
  const [catalogSection, setCatalogSection] = useState<MarketplaceCatalogSection>(voiceSetupLink === "llm" || onReturnToChatSetup ? "Models" : voiceSetupLink ? "Voices" : "Discover");
  useEffect(() => {
    try { sessionStorage.removeItem(voiceSetupLinkKey); } catch { /* optional navigation hint */ }
  }, [voiceSetupLink]);
  const [query, setQuery] = useState("");
  const [skills, setSkills] = useState<Skill[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [curated, setCurated] = useState<CuratedCatalogEntry[]>([]);
  const [internetItems, setInternetItems] = useState<InternetMarketplaceItem[]>([]);
  const [internetResultsKey, setInternetResultsKey] = useState("");
  const [internetCategory, setInternetCategory] = useState<InternetCategory>("all");
  const [internetLoading, setInternetLoading] = useState(false);
  const [internetError, setInternetError] = useState<{ key: string; message: string } | null>(null);
  const [internetHasMore, setInternetHasMore] = useState(false);
  const [internetPage, setInternetPage] = useState(1);
  const internetSearchGenerationRef = useRef(0);
  const internetResultCacheRef = useRef(new Map<string, InternetResultCache>());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const runtimeRouteKey = inventoryRouteKey(runtimeProvider, runtimeEndpoint);
  const [inventoryRefresh, setInventoryRefresh] = useState(0);
  const beginRuntimeRead = useLocalRouteReadFence(runtimeRouteKey);
  const [runtimeEvidence, setRuntimeEvidence] = useState<{ route: string; status: "Checking" | "unavailable" | "ready"; count: number | null } | null>(null);
  const runtimeStatus = runtimeEvidence?.route === runtimeRouteKey ? runtimeEvidence.status : "Checking";
  const runtimeModelCount = runtimeEvidence?.route === runtimeRouteKey ? runtimeEvidence.count : null;
  useLayoutEffect(() => { setRuntimeEvidence(null); }, [runtimeRouteKey]);
  const [hardware, setHardware] = useState<LocalCapacitySnapshot | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const mcp = useMarketplaceMcp(setNotice);
  const {
    connections,
    tools: mcpTools,
    selectedConnectionId,
    setSelectedConnectionId,
    serverId,
    setServerId,
    endpoint,
    setEndpoint,
    busy: mcpBusy,
    error: mcpError,
    connect: connectMcp,
    refreshHealth: refreshMcpHealth,
    downloadRea,
    connectRea,
    changeState: changeMcpState,
  } = mcp;

  const installMcpEntry = async (entry: MarketplaceEntry, connectionString?: string) => {
    if (entry.adapter === "local-mcp-filesystem") {
      setNotice("Choose one local folder to share with the read-only Filesystem MCP server.");
      const picked = await request("workspace.pickFolder");
      if (!picked.ok) {
        setNotice(picked.error?.message ?? "The folder picker could not be opened.");
        return;
      }
      const folderPath = (picked.result as { path?: string | null }).path;
      if (!folderPath) return;
      setNotice("Installing the pinned Filesystem MCP package and connecting locally…");
      await mcp.connectFilesystem(folderPath);
    } else if (entry.adapter === "local-mcp-playwright") {
      setNotice("Installing the pinned Playwright MCP package and connecting locally…");
      await mcp.connectPlaywright();
    } else if (entry.adapter === "local-mcp-postgres" && connectionString) {
      setNotice("Installing the pinned PostgreSQL MCP package and connecting to localhost…");
      await mcp.connectPostgres(connectionString);
    } else if (entry.adapter === "local-mcp-figma") {
      setNotice("Connecting to Figma's local desktop MCP server…");
      await mcp.connectLocalServer("figma-desktop", "http://127.0.0.1:3845/mcp");
    } else if (entry.adapter === "local-mcp-supabase") {
      setNotice("Connecting to the local Supabase CLI MCP endpoint…");
      await mcp.connectLocalServer("supabase-local", "http://127.0.0.1:54321/mcp");
    }
  };

  const installVoiceEntry = async (entry: Pick<MarketplaceEntry, "adapter">) => {
    if (voiceBusy) return;
    const isPiper = entry.adapter === "local-voice-piper";
    const isWhisper = entry.adapter === "local-voice-whisper";
    const isChatterbox = entry.adapter === "local-voice-chatterbox";
    const isPocketTts = entry.adapter === "local-voice-pocket-tts";
    const isQwen3 = entry.adapter === "local-voice-qwen3-tts";
    const method = isWhisper ? "whisper" : isChatterbox ? "chatterbox" : isPocketTts ? "pocket" : isQwen3 ? "qwen3" : isPiper ? "piper" : "kokoro";
    const modelName = isWhisper ? "Whisper large-v3" : isChatterbox ? "Chatterbox Nano" : isPocketTts ? "Pocket TTS" : isQwen3 ? "Qwen3-TTS 0.6B CustomVoice" : isPiper ? "Piper" : "Kokoro";
    const removing = (isQwen3 && localStorage.getItem("skai.voice.qwen3TtsInstalled") === "true")
      || (isChatterbox && localStorage.getItem("skai.voice.chatterboxInstalled") === "true");
    const removeMethod = isChatterbox ? "voice.chatterbox.remove" : "voice.qwen3.remove";
    setVoiceBusy(true);
    setNotice(removing ? `Removing ${modelName} and its local runtime…` : `Preparing an isolated local ${modelName} runtime…`);
    try {
      if (removing) {
        const removed = await request(removeMethod);
        const state = removed.result as { removed?: boolean; error?: string } | undefined;
        if (!removed.ok || !state?.removed) throw new Error(state?.error ?? removed.error?.message ?? `${modelName} could not be removed.`);
        localStorage.removeItem(isChatterbox ? "skai.voice.chatterboxInstalled" : "skai.voice.qwen3TtsInstalled");
        await refreshInstalledVoiceModels();
        setNotice(`${modelName} and its local runtime were removed from this device.`);
        return;
      }
      const started = await request(`voice.${method}.install.start`);
      if (!started.ok) throw new Error(started.error?.message ?? `${isPiper ? "Piper" : "Kokoro"} installation could not start.`);
      const deadline = Date.now() + (isQwen3 ? 90 : isPocketTts ? 35 : isChatterbox ? 45 : isWhisper ? 60 : 10) * 60_000;
      while (Date.now() < deadline) {
        const status = await request(`voice.${method}.install.status`);
        if (!status.ok) throw new Error(status.error?.message ?? `${isPiper ? "Piper" : "Kokoro"} installation status could not be read.`);
        const state = status.result as { installed?: boolean; status?: string; step?: string; error?: string };
        if (state.installed || state.status === "installed") {
          if (isWhisper) localStorage.setItem("skai.voice.whisperInstalled", "true");
          else {
            if (isPocketTts) localStorage.setItem("skai.voice.pocketTtsInstalled", "true");
            if (isQwen3) localStorage.setItem("skai.voice.qwen3TtsInstalled", "true");
            if (isChatterbox) localStorage.setItem("skai.voice.chatterboxInstalled", "true");
            await refreshInstalledVoiceModels();
          }
          setNotice(`${modelName} is installed, checksum-verified, and ready for ${isWhisper ? "offline transcription" : "local speech"}.`);
          return;
        }
        if (state.status === "failed") throw new Error(state.error ?? `${modelName} installation failed.`);
        setNotice(state.step ? `${modelName} setup · ${state.step}` : `Installing ${modelName} locally…`);
        await new Promise((resolve) => window.setTimeout(resolve, 1_500));
      }
      throw new Error(`${modelName} setup is still running. Return to Marketplace later to check its installed status.`);
    } catch (installError) {
      setNotice(installError instanceof Error ? installError.message : `${modelName} installation failed.`);
    } finally { setVoiceBusy(false); }
  };

  const runModelTransformer = async (entry: MarketplaceEntry) => {
    const pickFolder = async (message: string) => {
      setNotice(message);
      const response = await request("workspace.pickFolder");
      if (!response.ok) throw new Error(response.error?.message ?? "The folder picker could not be opened.");
      const path = (response.result as { path?: string | null }).path;
      if (!path) throw new Error("No folder was selected.");
      return path;
    };
    try {
      const modelPath = await pickFolder("Choose the source model folder…");
      const outputPath = await pickFolder("Choose a different output folder…");
      const planResponse = await request("model.transformers.plan", { adapterId: entry.adapter, modelPath, outputPath });
      if (!planResponse.ok) throw new Error(planResponse.error?.message ?? "The model transformation plan could not be created.");
      const plan = planResponse.result as { command: string; canRun: boolean; warnings?: string[] };
      if (!plan.canRun) throw new Error([...(plan.warnings ?? []), "This adapter is available for inspection but not executable through Skai yet."].join(" "));
      if (!window.confirm(`Run this local model transformation?\n\n${plan.command}\n\n${(plan.warnings ?? []).join("\n")}`)) {
        setNotice("Model transformation cancelled before launch.");
        return;
      }
      const started = await request("model.transformers.start", { adapterId: entry.adapter, modelPath, outputPath, confirm: true });
      if (!started.ok) throw new Error(started.error?.message ?? "The model transformation could not start.");
      const run = started.result as { id: string };
      setNotice("Model transformation started. Skai will keep the output in the selected folder.");
      for (let attempt = 0; attempt < 7_200; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1_000));
        const statusResponse = await request("model.transformers.status", { id: run.id });
        if (!statusResponse.ok) throw new Error(statusResponse.error?.message ?? "The model transformation status could not be read.");
        const status = statusResponse.result as { status: string; output?: string; error?: string };
        if (["completed", "failed", "cancelled"].includes(status.status)) {
          setNotice(status.status === "completed" ? "Model transformation completed. Review the output folder before adding it to a runtime." : status.error ?? `Model transformation ${status.status}.`);
          return;
        }
        if (attempt % 10 === 0) setNotice(`Model transformation running…${status.output ? ` ${status.output.slice(-180)}` : ""}`);
      }
      setNotice("Model transformation is still running. Reopen the adapter to inspect its status.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Model transformation failed.");
    }
  };

  const callMcpTool = async (connection: McpConnection, tool: McpTool, argumentsValue: Record<string, unknown>) => {
    const capabilities = tool.requiredCapabilities.length > 0
      ? tool.requiredCapabilities
      : [tool.isMutating ? "mcp.invoke.write" : "mcp.invoke.read"];
    const response = await request("mcp.tool.call", {
      connectionId: connection.connectionId,
      toolName: tool.toolName,
      approvalId: crypto.randomUUID(),
      capabilities,
      arguments: argumentsValue,
    });
    if (!response.ok) throw new Error(response.error?.message ?? "The MCP tool call failed.");
    const result = response.result as { isError?: boolean; text?: string };
    if (result.isError) throw new Error(result.text || "The MCP server reported a tool error.");
    return result.text ?? "Tool completed without text output.";
  };

  const changeCatalogSection = (next: MarketplaceCatalogSection, nextQuery?: string) => {
    setCatalogSection(next);
    setView(next === "Discover" ? "discover" : next === "Models" ? "models" : next === "Image models" ? "imageModels" : next === "Image workflows" ? "imageWorkflows" : next === "Installed" || next === "Updates" ? "updates" : next === "Voices" ? "voices" : "catalog");
    if (!["Installed", "Staff Picks"].includes(next)) {
      const savedQuery = localStorage.getItem(`skai.marketplace.query.${next.toLowerCase()}`);
      let restoredQuery = savedQuery ?? "";
      if (savedQuery !== null) {
        try {
          const decoded: unknown = JSON.parse(savedQuery);
          if (typeof decoded === "string") restoredQuery = decoded;
        } catch { /* Earlier versions stored plain query text. */ }
      }
      setQuery(nextQuery ?? restoredQuery);
      setSelectedId(null);
    }
  };

  useEffect(() => marketplaceShortcut.listen((section) => changeCatalogSection(section)));
  const searchInternetMarketplace = async (category: InternetCategory, page: number, replace: boolean) => {
    const generation = ++internetSearchGenerationRef.current;
    const resultKey = internetSearchKey(category, query);
    const cached = internetResultCacheRef.current.get(resultKey);
    if (replace && cached) {
      setInternetItems(cached.items);
      setInternetResultsKey(resultKey);
      setInternetPage(cached.page);
      setInternetHasMore(cached.hasMore);
      setInternetError(cached.warning ? { key: resultKey, message: cached.warning } : null);
      if (Date.now() - cached.fetchedAt < 45_000) {
        setInternetLoading(false);
        return;
      }
    }
    setInternetLoading(true);
    setInternetError(null);
    try {
      const requestKey = `internet-search:${resultKey}:${page}`;
      const response = await sharedMarketplaceRead(requestKey, "marketplace.internet.search", { category, query: query.trim(), page });
      if (generation !== internetSearchGenerationRef.current) return;
      if (!response.ok) {
        setInternetError({ key: resultKey, message: response.error?.message ?? "Internet Marketplace search failed." });
        return;
      }
      const result = response.result as { items?: InternetMarketplaceItem[]; hasMore?: boolean; page?: number; providers?: Record<string, string> };
      const baseItems = replace ? [] : internetResultsKey === resultKey ? internetItems : cached?.items ?? [];
      const mergedItems = [...new Map([...baseItems, ...(result.items ?? [])].map((item) => [item.id, item])).values()];
      const nextPage = result.page ?? page;
      const hasMore = Boolean(result.hasMore);
      const providers = Object.entries(result.providers ?? {});
      const failedProviders = providers.filter(([, status]) => status.toLowerCase() !== "ready").map(([name]) => name);
      const readyProviders = providers.filter(([, status]) => status.toLowerCase() === "ready").length;
      const warning = providers.length === 0
        ? "No public catalog confirmed availability. Retry to check again."
        : failedProviders.length === 0
          ? null
          : readyProviders > 0
            ? `Some public catalogs are unavailable: ${failedProviders.join(", ")}.`
            : `Public catalogs are temporarily unavailable: ${failedProviders.join(", ")}.`;
      setInternetItems(mergedItems);
      setInternetResultsKey(resultKey);
      setInternetPage(nextPage);
      setInternetHasMore(hasMore);
      setInternetError(warning ? { key: resultKey, message: warning } : null);
      internetResultCacheRef.current.set(resultKey, { fetchedAt: Date.now(), page: nextPage, hasMore, items: mergedItems, warning });
    } catch {
      if (generation === internetSearchGenerationRef.current) setInternetError({ key: resultKey, message: "Online discovery could not reach its public catalogs. Check the connection and retry." });
    } finally {
      if (generation === internetSearchGenerationRef.current) setInternetLoading(false);
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const [catalogResponse, skillsResponse, connectionsResponse] =
        await Promise.all([
          sharedMarketplaceRead("catalog", "marketplace.catalog"),
          sharedMarketplaceRead("skills", "skills.list"),
          sharedMarketplaceRead("mcp-connections", "mcp.connections.list"),
        ]);
      void refreshInstalledVoiceModels();
      if (!catalogResponse.ok)
        throw new Error(
          catalogResponse.error?.message ??
            "Plugin catalog could not be loaded.",
        );
      if (!skillsResponse.ok)
        throw new Error(
          skillsResponse.error?.message ?? "Local skills could not be loaded.",
        );
      const catalog = catalogResponse.result as { tools?: Tool[]; catalogEntries?: CuratedCatalogEntry[] };
      setTools(catalog.tools ?? []);
      setCurated(catalog.catalogEntries ?? []);
      setSkills((skillsResponse.result as Skill[]) ?? []);
      if (connectionsResponse.ok) {
        const nextConnections =
          (connectionsResponse.result as { connections?: McpConnection[] })
            .connections ?? [];
        mcp.loadConnections(nextConnections);
      } else
        setNotice((current) =>
          current
            ? `${current} MCP connections could not be refreshed.`
            : "MCP connections could not be refreshed.",
        );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Plugins could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (view === "catalog" && !loading && !error && skills.length === 0 && tools.length === 0 && curated.length === 0) void load();
  }, [view]);
  useEffect(() => {
    let active = true;
    void sharedMarketplaceRead("system-capacity", "system.capacity").then((response) => {
      if (active && response.ok) setHardware(response.result as typeof hardware);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (loading) return;
    const ticket = beginRuntimeRead();
    if (!ticket) return;
    const params = { endpoint: runtimeEndpoint, provider: runtimeProvider };
    const publish = (status: "Checking" | "unavailable" | "ready", count: number | null = null) => {
      if (ticket.isCurrent()) setRuntimeEvidence({ route: runtimeRouteKey, status, count });
    };
    publish("Checking");
    if (!isLocalEndpoint(runtimeEndpoint)) { publish("unavailable"); ticket.finish(); return; }
    void (async () => {
      try {
        const response = await request("models.runtime.status", params);
        if (!ticket.isCurrent()) return;
        const evidence = response.ok ? response.result as { provider?: string; available?: boolean; status?: string } : null;
        if (!evidence?.available || (evidence.status !== undefined && evidence.status !== "ready") ||
          (evidence.provider !== undefined && evidence.provider.toLowerCase() !== runtimeProvider.toLowerCase())) {
          publish("unavailable");
          return;
        }
        publish("ready");
        try {
          const inventory = await request("models.list", params);
          if (inventory.ok && Array.isArray(inventory.result)) {
            publish("ready", countExactInventory(inventory.result, runtimeProvider, runtimeEndpoint));
          }
        } catch { /* Runtime responded; inventory remains unknown. */ }
      } catch { publish("unavailable"); }
      finally { ticket.finish(); }
    })();
  }, [beginRuntimeRead, inventoryRefresh, loading, runtimeEndpoint, runtimeProvider, runtimeRouteKey]);
  useEffect(() => {
    if (catalogSection !== "Internet") return;
    const timer = window.setTimeout(() => void searchInternetMarketplace(internetCategory, 1, true), 300);
    return () => {
      window.clearTimeout(timer);
      internetSearchGenerationRef.current += 1;
    };
  }, [catalogSection, internetCategory, query]);
  useEffect(() => {
    if (view === "catalog")
      localStorage.setItem(
        `skai.marketplace.query.${catalogSection.toLowerCase()}`,
        query,
      );
  }, [catalogSection, query, view]);

  const activeInternetKey = internetSearchKey(internetCategory, query);
  const activeInternetError = internetError?.key === activeInternetKey ? internetError.message : null;
  const visibleInternetItems = internetResultsKey === activeInternetKey ? internetItems : [];
  const entries = useMemo(() => createMarketplaceEntries(skills, tools, connections, query, curated, visibleInternetItems), [connections, curated, query, skills, tools, visibleInternetItems]);
  const installVoiceById = (voiceId: string) => {
    const adapterByVoiceId: Record<string, string> = {
      "kokoro-82m-onnx": "local-voice-kokoro",
      "kokoro-82m": "local-voice-kokoro",
      piper: "local-voice-piper",
      chatterbox: "local-voice-chatterbox",
      "pocket-tts": "local-voice-pocket-tts",
      "qwen3-tts": "local-voice-qwen3-tts",
      "whisper-large-v3": "local-voice-whisper",
    };
    const adapter = adapterByVoiceId[voiceId];
    const entry = adapter ? curated.find((item) => item.adapter === adapter && item.localOnly && item.installable) : undefined;
    // The compact Voice view has pinned Host installers independent of the legacy catalog loader.
    if (voiceId === "kokoro-82m-onnx") void installVoiceEntry({ adapter: "local-voice-kokoro" });
    else if (voiceId === "whisper-large-v3") void installVoiceEntry({ adapter: "local-voice-whisper" });
    else if (entry) void installVoiceEntry(entry);
    else setNotice("This voice is cataloged, but no verified local installer is connected yet.");
  };
  const sectionEntries = useMemo(() => filterMarketplaceEntries(entries, catalogSection), [catalogSection, entries]);
  const utilitySections = ["Skills", "Plugins", "MCP Servers", "External apps", "Skai built-ins", "Compatible plugins"] as const;
  const localUtility = utilitySections.some((item) => item === catalogSection);
  const utilityTitle = catalogSection === "Plugins" ? "Tools" : catalogSection === "MCP Servers" ? "MCP servers" : catalogSection;
  const selected = sectionEntries.find((entry) => entry.id === selectedId) ?? null;
  const groupedEntries = useMemo(() => groupMarketplaceEntries(sectionEntries), [sectionEntries]);
  const referenceTabs = [
    ["All", "sparkle"], ["LLMs", "model"], ["Image", "image"], ["Voice", "activity"],
    ["Video", "video"], ["3D", "model"], ["Skills", "sparkle"], ["Tools", "terminal"], ["MCP", "marketplace"],
  ] as const;
  const chooseReferenceTab = (tab: string, scope: "local" | "online" = catalogSection === "Internet" ? "online" : "local") => {
    if (scope === "online") {
      const onlineCategories: Record<string, InternetCategory> = { All: "all", LLMs: "llm", Image: "image", Voice: "voice", Video: "video", "3D": "3d", Skills: "skills", Tools: "tools", MCP: "mcp" };
      const category = onlineCategories[tab];
      if (!category) return;
      setInternetCategory(category);
      changeCatalogSection("Internet", query);
      return;
    }
    const localSections: Record<string, MarketplaceCatalogSection> = { All: "Discover", LLMs: "Models", Image: "Image models", Voice: "Voices", Video: "Image workflows", "3D": "3D", Skills: "Skills", Tools: "Plugins", MCP: "MCP Servers" };
    const section = localSections[tab];
    if (section) changeCatalogSection(section, query);
  };
  const referenceActiveTab = catalogSection === "Internet"
    ? ({ all: "All", llm: "LLMs", image: "Image", voice: "Voice", video: "Video", "3d": "3D", skills: "Skills", tools: "Tools", mcp: "MCP" } satisfies Record<InternetCategory, string>)[internetCategory]
    : ({ Discover: "All", Models: "LLMs", "Image models": "Image", Voices: "Voice", "Image workflows": "Video", Video: "Video", "3D": "3D", Skills: "Skills", Plugins: "Tools", "MCP Servers": "MCP", "External apps": "Tools", "Skai built-ins": "Tools", "Compatible plugins": "Tools" } as Partial<Record<MarketplaceCatalogSection, string>>)[catalogSection] ?? "All";
  const memory = marketplaceMemory(hardware);
  const inventoryLabel = runtimeModelCount === null ? "Inventory unknown" : `${runtimeModelCount} ${runtimeModelCount === 1 ? "model" : "models"}`;
  return (
    <div className={`feature-page plugins-page${localUtility ? " is-local-utility" : ""}`}>
      <aside
        className="plugins-customize-nav"
        aria-label="Marketplace sections"
      >
        <div className="plugins-nav-brand">
          <span className="plugins-nav-brand-mark" aria-hidden="true"><NavIcon name="sparkle" /></span>
          <div>
            <strong>Marketplace</strong>
            <small>Local capability catalog</small>
          </div>
        </div>
        <p className="plugins-customize-label">CATEGORIES</p>
        {([
          ["Discover", "sparkle"],
          ["Internet", "marketplace"],
          ["Models", "model"],
          ["Voices", "activity"],
          ["Skills", "sparkle"],
          ["Tools", "terminal"],
          ["Installed & updates", "memory"],
        ] as const).map(([item, icon]) => {
          const active = item === "Installed & updates"
            ? catalogSection === "Installed" || catalogSection === "Updates"
            : item === "Tools"
            ? ["MCP Servers", "External apps", "Skai built-ins", "Compatible plugins"].includes(catalogSection)
            : catalogSection === item;
          const destination: MarketplaceCatalogSection = item === "Installed & updates" ? "Updates" : item === "Tools" ? "MCP Servers" : item;
          return <button key={item} type="button" className={active ? "is-active" : ""} aria-current={active ? "page" : undefined} onClick={() => changeCatalogSection(destination)}><NavIcon name={icon} /><span>{item}</span>{item === "Models" && <small>Live</small>}{item === "Tools" && <small>{tools.length + skills.length}</small>}</button>;
        })}
        {["MCP Servers", "External apps", "Skai built-ins", "Compatible plugins"].includes(catalogSection) && <div className="plugins-tool-subnav" role="tablist" aria-label="Tools categories">
          {(["MCP Servers", "External apps", "Skai built-ins", "Compatible plugins"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={catalogSection === item} className={catalogSection === item ? "is-active" : ""} onClick={() => changeCatalogSection(item)}>{item === "MCP Servers" ? "MCP servers" : item}</button>)}
        </div>}
        <div className="plugins-nav-note">
          <span className="plugins-nav-note-dot" aria-hidden="true" />
          <div><strong>Stays on this device</strong><small>Review source, runtime, and permissions before connecting.</small></div>
        </div>
      </aside>
      <div className="plugins-main">
        <header className={`marketplace-reference-titlebar${view === "catalog" ? "" : " is-subview"}`}>
          <div className="marketplace-reference-heading"><span className="marketplace-reference-mark"><NavIcon name="marketplace" /></span><div><h1>Marketplace</h1><p>Models, skills, tools and MCP servers.</p></div></div>
          {view === "catalog" && <label className="marketplace-reference-search"><NavIcon name="search" /><span className="sr-only">Search Marketplace</span><input value={query} maxLength={160} onChange={(event) => setQuery(event.target.value)} placeholder={localUtility ? `Search ${utilityTitle.toLowerCase()}` : catalogSection === "Internet" ? "Search public models, skills, and tools…" : "Search models, skills, tools, and MCP servers…"} /></label>}
          <div className="marketplace-directory-actions">
            {!voiceSetupLink && !localUtility && onNavigate && <Button type="button" variant="ghost" onClick={() => { rememberVoiceReturn("marketplace"); onNavigate("voice-workbench"); }}>Voice setup</Button>}
            <Button type="button" variant="secondary" onClick={() => {
              if (catalogSection === "Internet") changeCatalogSection("Discover", "");
              else {
                setInternetCategory("all");
                changeCatalogSection("Internet", "");
              }
            }}>{catalogSection === "Internet" ? "Back to Discover" : "Browse online"}</Button>
          </div>
        </header>
        <nav className="marketplace-reference-tabs" aria-label="Marketplace types">
          {referenceTabs.map(([tab, icon]) => <button key={tab} type="button" className={referenceActiveTab === tab ? "is-active" : ""} aria-current={referenceActiveTab === tab ? "page" : undefined} onClick={() => chooseReferenceTab(tab)}><NavIcon name={icon} /><span>{tab}</span></button>)}
        </nav>
        {!localUtility && <section className="marketplace-reference-hardware" aria-label="Local hardware and runtime status">
          <div className="marketplace-reference-ready">
            <NavIcon name="activity" />
            <div><strong role="status">{memory.label}</strong><small>Check each model for fit.</small></div>
          </div>
          <div><NavIcon name="model" /><span><small>RAM available</small><strong>{formatMemory(memory.ram)}</strong></span></div>
          <div><NavIcon name="activity" /><span><small>{memory.gpuLabel}</small><strong>{formatMemory(memory.gpu ?? memory.total)}</strong></span></div>
          <div><NavIcon name="memory" /><span><small>Local runtime</small><strong>{runtimeStatus === "ready" ? runtimeProvider : runtimeStatus === "Checking" ? "Checking" : "Unavailable"}{runtimeStatus === "ready" && <> <em>{inventoryLabel}</em></>}</strong></span></div>
        </section>}
        {onReturnToChatSetup && <Button type="button" onClick={onReturnToChatSetup}>Return to chat setup</Button>}
        {voiceSetupLink === "llm" && <Button type="button" onClick={() => onNavigate?.("voice-workbench")}>Return to Voice setup</Button>}
        {voiceSetupLink && voiceSetupLink !== "llm" ? <VoicePackageReview key={voiceSetupLink} pkg={voiceSetupLink} onReturn={() => onNavigate?.("voice-workbench")} /> : view !== "catalog" ? (
          <MarketplacePage
            key={view}
            runtimeProvider={runtimeProvider}
            runtimeEndpoint={runtimeEndpoint}
            onInventoryRefresh={() => setInventoryRefresh((value) => value + 1)}
            initialSection={view === "discover" ? "Discover" : view === "models" ? "Models" : view === "imageModels" ? "Image models" : view === "imageWorkflows" ? "Image workflows" : view === "voices" ? "Voices" : "Installed"}
            initialQuery={query}
            query={query}
            onQueryChange={setQuery}
            onBack={() => changeCatalogSection("Discover")}
            onSectionChange={(section) => changeCatalogSection(section as MarketplaceCatalogSection)}
            onNavigate={onNavigate}
            onSelectAirLlmModel={onSelectAirLlmModel}
            onImageChange={onImageChange}
            onImportWorkflow={onImportWorkflow}
            onInstallVoice={installVoiceById}
            voiceBusy={voiceBusy}
            voiceInstallNotice={notice}
            benchmarkByKey={benchmarkByKey}
          />
        ) : (
          <>
            {catalogSection === "Skills" && <BuiltInSkillsCatalog query={query} onClear={() => setQuery("")} />}
            {localUtility && catalogSection !== "Skills" && <section className="marketplace-utility-heading" aria-labelledby="marketplace-utility-title">
              <div><h2 id="marketplace-utility-title">{utilityTitle}</h2><p>{catalogSection === "MCP Servers" ? "Connect a server running on this device. Connection and tool approval are separate." : "Review tools and their requirements. A catalog listing does not mean a tool is available to this workspace."}</p></div>
              <Button type="button" variant="secondary" disabled={loading} onClick={() => void load()}>{loading ? "Refreshing…" : "Refresh catalog"}</Button>
              <nav className="marketplace-utility-nav" aria-label="Tool categories">{utilitySections.filter((section) => section !== "Skills").map((section) => <button type="button" key={section} aria-current={catalogSection === section ? "page" : undefined} onClick={() => changeCatalogSection(section)}>{section === "Plugins" ? "All tools" : section === "MCP Servers" ? "MCP servers" : section}</button>)}</nav>
              <details className="marketplace-utility-help"><summary>How availability works</summary><p>Local catalog entries have individual sources, requirements, and permission states. Browse online is separate and does not install or enable anything.</p></details>
            </section>}
            <header className="plugins-topbar">
              <div className="plugins-heading-lockup">
                <span className="plugins-heading-mark" aria-hidden="true"><NavIcon name={catalogSection === "Discover" ? "sparkle" : catalogSection === "Internet" ? "marketplace" : catalogSection === "MCP Servers" || catalogSection === "External apps" || catalogSection === "Skai built-ins" || catalogSection === "Compatible plugins" ? "terminal" : "project"} /></span>
                <div><p className="plugins-eyebrow">SKAI MARKETPLACE</p><h2>{catalogSection === "MCP Servers" ? "MCP servers" : catalogSection === "Skills" ? "Installed and existing skills" : catalogSection}</h2><p className="plugins-heading-description">{catalogSection === "Discover" ? "Search local models and inspect what can be installed on this device." : catalogSection === "Internet" ? "Discover public models, skills, tools, and MCP servers without implying they are safe or installable." : catalogSection === "MCP Servers" ? "Connect a local MCP server or review the available package." : catalogSection === "Skai built-ins" ? "Hand-picked capabilities already built into Skai." : catalogSection === "Compatible plugins" ? "Plugins and skills that work inside Skai Desktop." : `Browse ${catalogSection.toLowerCase()} available on this device.`}</p></div>
              </div>
              <div className="plugins-heading-meta"><StatusBadge tone={catalogSection === "Internet" ? "neutral" : "success"}>{catalogSection === "Internet" ? "Internet discovery" : "Local catalog"}</StatusBadge><span className="plugins-count">{sectionEntries.length} {catalogSection === "Discover" ? "available" : catalogSection.toLowerCase()}</span></div>
              <div className="plugins-topbar-actions">
                {catalogSection !== "Skills" && <label className="plugins-search">
                  <span className="sr-only">Search marketplace</span>
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={`Search ${catalogSection.toLowerCase()}`}
                  />
                </label>}
                {catalogSection === "Internet" && <label className="plugins-search plugins-internet-filter"><span className="sr-only">Internet category</span><select value={internetCategory} onChange={(event) => setInternetCategory(event.target.value as InternetCategory)}><option value="all">All online categories</option><option value="llm">LLM models</option><option value="image">Image models</option><option value="voice">Voice models</option><option value="video">Video models</option><option value="3d">3D models</option><option value="skills">Skills</option><option value="tools">Developer tools</option><option value="mcp">MCP servers</option></select></label>}
                <Button
                  variant="ghost"
                  className="plugins-icon-button"
                  aria-label="Refresh marketplace"
                  title="Refresh marketplace"
                  disabled={loading}
                  onClick={() => void load()}
                >
                  <NavIcon name="refresh" />
                </Button>
                {catalogSection === "MCP Servers" && (
                  <Button
                    variant="primary"
                    className="plugins-add-button"
                    onClick={() =>
                      document.getElementById("plugins-endpoint")?.focus()
                    }
                  >
                    <NavIcon name="plus" />
                    Connect server
                  </Button>
                )}
              </div>
            </header>
            {notice && (
              <div className="plugins-catalog-notice" role="status">
                {notice}
              </div>
            )}
            {catalogSection === "Discover" && !query.trim() && (
              <section className="plugins-start-panel" aria-label="Marketplace actions">
                <div><p className="section-kicker">LOCAL WORKSPACE</p><h3>Marketplace</h3><p>Model search finds packages for local runtimes. Inference stays on your configured runtime.</p><div className="marketplace-runtime-state"><strong>Local runtime</strong><StatusBadge tone={runtimeStatus === "ready" ? "success" : runtimeStatus === "unavailable" ? "danger" : "warning"}>{runtimeStatus}</StatusBadge><span>{runtimeStatus === "ready" ? `${runtimeProvider} · ${inventoryLabel}` : "No responding local runtime detected"}</span></div></div>
                <div className="plugins-start-actions"><Button variant="primary" type="button" onClick={() => changeCatalogSection("Models")}>Search models</Button><Button variant="secondary" type="button" onClick={() => changeCatalogSection("MCP Servers")}>Connect MCP</Button><Button variant="secondary" type="button" onClick={() => changeCatalogSection("Updates")}>Installed &amp; updates</Button></div>
              </section>
            )}
            {error && catalogSection !== "Internet" ? (
              <div className="surface-error" role="alert">
                <strong>{catalogSection === "Skills" ? "Installed skills are unavailable" : "Marketplace is unavailable"}</strong>
                <p>{error}</p>
                <Button variant="secondary" onClick={() => void load()}>
                  Retry
                </Button>
              </div>
            ) : (loading && catalogSection !== "Internet") || (catalogSection === "Internet" && internetLoading && sectionEntries.length === 0) ? (
              <EmptyState
                title={catalogSection === "Internet" ? "Searching the Internet Marketplace…" : "Loading Marketplace…"}
                description={catalogSection === "Internet" ? "Reading public registries and keeping source provenance attached to every result." : "Reading tools and skills available in Skai."}
              />
            ) : catalogSection === "3D" ? (
              <section className="marketplace-local-availability" aria-labelledby="marketplace-local-3d-title">
                <p className="section-kicker">LOCAL 3D</p>
                <h3 id="marketplace-local-3d-title">No local 3D model catalog is connected</h3>
                <p>Skai can open its local 3D workspace, but it does not yet have a Marketplace-backed local 3D download catalog. Browsing public 3D models is a separate choice.</p>
                <div className="plugins-start-actions">{onNavigate && <Button variant="secondary" type="button" onClick={() => onNavigate("images")}>Open 3D workspace</Button>}<Button variant="primary" type="button" onClick={() => chooseReferenceTab("3D", "online")}>Browse public 3D models</Button></div>
              </section>
            ) : activeInternetError && catalogSection === "Internet" && sectionEntries.length === 0 ? (
              <div className="surface-error" role="alert"><strong>Internet discovery is unavailable</strong><p>{activeInternetError}</p><Button variant="secondary" onClick={() => void searchInternetMarketplace(internetCategory, 1, true)}>Retry</Button></div>
            ) : sectionEntries.length === 0 ? (
              <EmptyState
                title={localUtility && !query.trim() ? `No ${utilityTitle.toLowerCase()} listed` : "No matching items"}
                description={localUtility && !query.trim() ? (catalogSection === "MCP Servers" ? "Connect a local server below to review its tools." : "Refresh the local catalog or choose a different category.") : "Try another search or choose a different category."}
                action={
                  (!localUtility || Boolean(query.trim())) && <Button
                    variant="secondary"
                    onClick={() => {
                      setQuery("");
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <>
                {activeInternetError && catalogSection === "Internet" && <div className="plugins-catalog-notice marketplace-inline-error" role="status"><span>{activeInternetError} Existing results are still available.</span><Button variant="ghost" type="button" onClick={() => void searchInternetMarketplace(internetCategory, 1, true)}>Retry</Button></div>}
                <MarketplaceCatalogBrowser
                  groups={groupedEntries}
                  selected={selected}
                  connections={connections}
                  busy={mcpBusy}
                  error={mcpError}
                  onToggleSelect={(id) => setSelectedId((current) => current === id ? null : id)}
                  onDownloadRea={downloadRea}
                  onConnectRea={connectRea}
                  onFindLocalPackage={(entry) => changeCatalogSection("Models", entry.name)}
                  onInstallMcp={(entry) => void installMcpEntry(entry)}
                  onInstallVoice={(entry) => void installVoiceEntry(entry)}
                  onRunModelTransformer={(entry) => void runModelTransformer(entry)}
                  voiceBusy={voiceBusy}
                />
              </>
            )}
            {catalogSection === "Internet" && internetHasMore && <div className="plugins-catalog-more"><Button variant="secondary" disabled={internetLoading} onClick={() => void searchInternetMarketplace(internetCategory, internetPage + 1, false)}>{internetLoading ? "Loading online results…" : "Load more online results"}</Button></div>}
            {catalogSection === "MCP Servers" && <McpConnectionsPanel
              connections={connections}
              toolsByConnection={mcpTools}
              selectedConnectionId={selectedConnectionId}
              onSelectConnection={setSelectedConnectionId}
              busy={mcpBusy}
              onRefreshHealth={(connection) => void refreshMcpHealth(connection)}
              onChangeState={(connection, method) => void changeMcpState(connection, method)}
              serverId={serverId}
              onServerIdChange={setServerId}
              endpoint={endpoint}
              onEndpointChange={setEndpoint}
              onConnect={() => void connectMcp()}
              onCallTool={callMcpTool}
              error={mcpError}
            />}
          </>
        )}
      </div>
    </div>
  );
}
