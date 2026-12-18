export function isLocalAuthEnabled(nodeEnv: string | undefined, enabled: string | undefined) {
  return nodeEnv === "development" && enabled === "true";
}

export function isLocalClientAuthEnabled(isViteDev: boolean, enabled: string | undefined) {
  return isViteDev && enabled === "true";
}
