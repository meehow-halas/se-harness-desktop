// Terminal size for a new session: estimated from the window until the open view attaches and resizes it.
export function viewportCells(): { cols: number; rows: number } {
  return {
    cols: Math.max(20, Math.floor(window.innerWidth / 8)),
    rows: Math.max(10, Math.floor((window.innerHeight - 120) / 17)),
  };
}
