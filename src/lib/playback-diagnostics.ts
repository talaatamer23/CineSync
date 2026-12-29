export function describeHlsFailure(type: string): string {
  if (type === "networkError") return "The stream could not be loaded. Try again or choose another available player.";
  if (type === "mediaError") return "The media could not be decoded by this browser. Try another available player.";
  return "HLS playback failed. Try again or choose another available player.";
}

export function isRoomReset(previousUrl: string, nextUrl: string): boolean {
  return Boolean(previousUrl) && !nextUrl;
}

export function describePageFailure(error: unknown): string {
  if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return "The webpage timed out while CineSync was loading it. Try again or open the original page.";
  }
  return "Could not reach the webpage. Try again or open the original page.";
}
