using System.Text.RegularExpressions;

namespace SkaiDesktop.AgentHost.Protocol;

public static partial class AgentHostLoop
{
    // Reviewed distribution metadata, not an install receipt. Ollama resolves these
    // names at pull time and Skai does not attest the installed digest.
    private sealed record ReviewedOllamaModel(
        string Repository, string Name, string Publisher, string Capabilities,
        string RuntimeRequirement, string ReviewedArtifact, string ReviewedSha256,
        long SizeBytes, int? ContextLength)
    {
        public bool Matches(string query)
        {
            var terms = Regex.Split(query, @"[^\p{L}\p{N}]+").Where(term => term.Length > 0).ToArray();
            var keywords = $"{Repository} {Name} {Publisher} Q4_K_M GGUF";
            return terms.Length == 0 || terms.All(term => keywords.Contains(term, StringComparison.OrdinalIgnoreCase));
        }
    }

    private static readonly ReviewedOllamaModel[] ReviewedGemmaOllamaCatalog =
    [
        new("gemma4:12b-it-q4_K_M", "Gemma 4 12B Instruct", "Google DeepMind · Ollama library",
            "Text replies. Image input is available only when Skai verifies vision support for the selected model and runtime. Not a voice engine or image generator.",
            "Local Ollama with support for the Gemma 4 12B Q4_K_M package, including its projector and draft layers.",
            "Ollama registry manifest for 12b-it-q4_K_M",
            "6114515d63c17436a7c0417d82820ac65ad643e2806c5a3c89cb62846436ed0b",
            8021618941L, 262_144),
        new("hf.co/ego-ai/Gemma-4-31B-Persona-Voice-GGUF:Q4_K_M", "Gemma 4 31B Persona (text)", "ego-ai · Hugging Face",
            "English conversational text replies. Despite the upstream name, this GGUF does not include speech recognition, speech output, or live calls.",
            "Local Ollama with support for Gemma 4 31B GGUF and Hugging Face pulls. No voice runtime is installed by this download.",
            "Hugging Face revision 9791d4282fa7ccd5ef5b24818fbcf7b20f8c50e2 · Gemma-4-31B-Persona-Voice-Q4_K_M.gguf",
            "ecc91950beaff35d7b3057dfe2b5e5d6a5e0f66bf69228b179b08bd3054619f7",
            18_687_064_064L, null),
    ];

    private static object[] ReviewedGemmaOllamaRows(string query) =>
        ReviewedGemmaOllamaCatalog.Where(model => model.Matches(query)).Select(model => new
        {
            id = $"ollama:{model.Repository}", repository = model.Repository, name = model.Name,
            source = "Ollama", kind = "llm", downloads = 0L, likes = 0L, uncensored = false,
            tags = new[] { "text-generation", "gguf", "q4_k_m", "gemma4" },
            sizeBytes = model.SizeBytes, contextLength = model.ContextLength, license = "Apache-2.0",
            installRoute = "ollama-pull", installable = true,
            reviewedPackage = new
            {
                publisher = model.Publisher, capabilities = model.Capabilities, runtimeRequirement = model.RuntimeRequirement,
                reviewedArtifact = model.ReviewedArtifact, reviewedSha256 = model.ReviewedSha256,
            },
        }).ToArray();
}
