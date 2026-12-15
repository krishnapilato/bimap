/** A file to save: its suggested name and what the save dialog calls it. */
export interface FileKind { name: string; description: string; mime: string; extension: `.${string}` }

interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle>;
}

/** Saves through the browser's save dialog where there is one, or as a download; false when cancelled. */
export async function saveFile(blob: Blob, kind: FileKind): Promise<boolean> {
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (!picker) {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: kind.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return true;
  }
  try {
    const file = await picker.call(window, { suggestedName: kind.name, types: [{ description: kind.description, accept: { [kind.mime]: [kind.extension] } }] });
    const stream = await file.createWritable();
    await stream.write(blob);
    await stream.close();
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false;
    throw error;
  }
}
