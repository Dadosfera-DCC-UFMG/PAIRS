// `navigator.platform` is deprecated and lies under emulation. `userAgentData`
// is the supported replacement where it exists; the userAgent string is the
// fallback everywhere else.
export function isAppleKeyboard(): boolean {
  const data = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
  const platform = data?.platform ?? navigator.userAgent
  return /mac|iphone|ipad|ipod/i.test(platform)
}

/** The modifier label to show in help text: "⌘" on Apple, "Ctrl" elsewhere. */
export function modifierKeyLabel(): string {
  return isAppleKeyboard() ? '⌘' : 'Ctrl'
}
