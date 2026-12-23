// Text the shared controls speak for themselves (026 C1.3). Kept here, next to the wrappers, so they go through one place.
export const UI_STRINGS = {
  close: 'Close',
  dismiss: 'Dismiss',
  retry: 'Retry',
  tryAgain: 'Try again',
  backFrom: (title: string): string => `Back from ${title}`,
  showSuggestions: (label: string): string => `${label}: show suggestions`,
} as const;
