/** Keep fullscreen optional for embedded hosts and browsers without the API. */
export async function enterEditorFullscreen(element: {
  requestFullscreen?: () => Promise<void>;
}): Promise<boolean> {
  if (!element.requestFullscreen) return false;
  try {
    await element.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}
