export async function resolve(specifier, context, defaultResolve) {
  if (specifier.endsWith("/supportVoiceCallController")) {
    return defaultResolve(`${specifier}.ts`, context, defaultResolve);
  }
  return defaultResolve(specifier, context, defaultResolve);
}
