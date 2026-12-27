import { createId } from './format';
import { parseGcodeHeader } from './gcodeParser';
import type { GcodeMeta, ModelFile, ModelFileFormat } from '../types/models';

export const WARN_MODEL_FILE_BYTES = 50 * 1024 * 1024;

export const MODEL_FILE_ACCEPT = '.stl,.3mf,.cxprj,.gcode';

export function detectModelFileFormat(filename: string): ModelFileFormat | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.stl')) return 'stl';
  if (lower.endsWith('.3mf')) return '3mf';
  if (lower.endsWith('.gcode')) return 'gcode';
  if (lower.endsWith('.cxprj')) return 'cxprj';
  return null;
}

export function suggestTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.(stl|3mf|gcode|cxprj)$/i, '');
  const cleaned = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export async function extractGcodeMetadata(file: File): Promise<GcodeMeta | undefined> {
  try {
    const headText = await file.slice(0, 64 * 1024).text();
    const tailText =
      file.size > 64 * 1024 ? await file.slice(file.size - 32 * 1024).text() : '';
    return parseGcodeHeader(`${headText}\n${tailText}`);
  } catch {
    return undefined;
  }
}

export async function buildModelFileRecord(
  projectId: string,
  file: File,
  format: ModelFileFormat,
  createdAt = new Date().toISOString()
): Promise<ModelFile> {
  const gcodeMeta = format === 'gcode' ? await extractGcodeMetadata(file) : undefined;
  return {
    id: createId(),
    projectId,
    name: file.name,
    format,
    sizeBytes: file.size,
    blob: file,
    gcodeMeta,
    createdAt,
  };
}
