const compiledTypeScriptModules = ["/supportVoiceCallSession", "/supportVoiceCallController", "/companionChatSession", "/companionIncomingCallPolicy", "/localOnly"];

export async function resolve(specifier, context, defaultResolve) {
  if (compiledTypeScriptModules.some((suffix) => specifier.endsWith(suffix))) {
    return defaultResolve(`${specifier}.ts`, context, defaultResolve);
  }
  return defaultResolve(specifier, context, defaultResolve);
}
