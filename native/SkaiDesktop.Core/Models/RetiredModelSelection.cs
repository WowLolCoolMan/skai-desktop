namespace SkaiDesktop.Core.Models;

/// <summary>Recognizes retired model selections without matching them to another local runtime.</summary>
public static class RetiredModelSelection
{
    public const string Provider = "retired-local-selection";
    public const string Message = "This local model runtime is no longer supported. Choose a supported model and provider.";

    public static bool IsRetiredProvider(string? provider) =>
        provider?.Trim() is { } name && (name.Equals(Provider, StringComparison.OrdinalIgnoreCase)
            || name.Equals("AirLLM", StringComparison.OrdinalIgnoreCase)
            || name.Equals("Hugging Face \u00b7 AirLLM", StringComparison.OrdinalIgnoreCase)
            || name.Equals("huggingface-airllm", StringComparison.OrdinalIgnoreCase));

    public static bool IsRetiredModelId(string? model) =>
        model?.Trim() is { } id && (id.StartsWith("airllm:", StringComparison.OrdinalIgnoreCase)
            || id.StartsWith("huggingface-airllm:", StringComparison.OrdinalIgnoreCase));

    public static bool IsRetired(string? provider, string? model) =>
        IsRetiredProvider(provider) || IsRetiredModelId(model)
        || (string.IsNullOrWhiteSpace(provider) && IsUnboundRepository(model));

    private static bool IsUnboundRepository(string? model)
    {
        if (string.IsNullOrWhiteSpace(model) || model.Length > 512) return false;
        var id = model.Trim();
        if (id.StartsWith("hf.co/", StringComparison.OrdinalIgnoreCase)) return false;
        if (id.StartsWith('/') || id.StartsWith('\\') || (id.Length > 2 && char.IsAsciiLetter(id[0]) && id[1] == ':' && (id[2] == '/' || id[2] == (char)92))) return true;
        var slash = id.IndexOf('/');
        return slash > 0 && slash < id.Length - 1 && slash == id.LastIndexOf('/')
            && id.All(c => char.IsAsciiLetterOrDigit(c) || c is '/' or '-' or '_' or '.');
    }

    public static string? NormalizeStoredProvider(string? provider, string? model) =>
        IsRetired(provider, model) ? Provider : string.IsNullOrWhiteSpace(provider) ? null : provider.Trim();

    public static void RequireSupported(string? provider, string? model)
    {
        if (IsRetired(provider, model)) throw new RetiredModelSelectionException();
    }

    /// <summary>Bind a request to an explicit provider or the saved compatible selection, never to a replacement for a retired one.</summary>
    public static string ResolveRequestProvider(AppSettings settings, string? requestedProvider, string model)
    {
        var explicitlyBound = !string.IsNullOrWhiteSpace(requestedProvider);
        var sameModel = string.Equals(model, settings.Model, StringComparison.OrdinalIgnoreCase);
        if (!explicitlyBound && !sameModel) RequireSupported(null, model);
        if (sameModel && IsRetired(settings.ModelProvider, settings.Model))
            throw new RetiredModelSelectionException();
        var provider = explicitlyBound ? requestedProvider!.Trim() : settings.ModelProvider;
        RequireSupported(provider, model);
        return provider;
    }

    /// <summary>Other settings may be saved while a selection is retired; replacing it requires a complete new pair.</summary>
    public static void ValidatePreferenceChange((string? Provider, string? Model) before, (string? Provider, string? Model) after,
        bool providedProvider, bool providedModel, bool optional = false)
    {
        if (before == after) return;
        if (optional && providedProvider && providedModel && string.IsNullOrWhiteSpace(after.Provider)
            && string.IsNullOrWhiteSpace(after.Model)) return;
        if (IsRetired(before.Provider, before.Model) && (!providedProvider || !providedModel
            || string.IsNullOrWhiteSpace(after.Provider) || string.IsNullOrWhiteSpace(after.Model)))
            throw new RetiredModelSelectionException();
        RequireSupported(after.Provider, after.Model);
    }
}

/// <summary>A saved selection requires an explicit user replacement.</summary>
public sealed class RetiredModelSelectionException() : InvalidOperationException(RetiredModelSelection.Message) { }
