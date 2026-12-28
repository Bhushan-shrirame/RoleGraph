import JSZip from 'jszip';
import type { ArtifactFile } from '../types/run';
import { normalizePath } from '../engine/permissions';

export const MAX_IMPORT_FILES = 120;
export const MAX_IMPORT_TOTAL_BYTES = 2 * 1024 * 1024; // 2 MB

const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.md', '.txt',
  '.html', '.css', '.scss', '.yaml', '.yml', '.toml', '.env.example', '.gitignore',
]);

function isTextFile(path: string): boolean {
  const lower = path.toLowerCase();
  if (lower.endsWith('dockerfile') || lower.endsWith('readme')) return true;
  const dot = lower.lastIndexOf('.');
  if (dot === -1) return false;
  return TEXT_EXTENSIONS.has(lower.slice(dot));
}

export async function exportArtifactsAsZip(artifacts: ArtifactFile[], filename = 'rolegraph-release.zip'): Promise<void> {
  const zip = new JSZip();
  for (const art of artifacts) {
    zip.file(normalizePath(art.path), art.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importZipFile(file: File): Promise<ArtifactFile[]> {
  if (file.size > MAX_IMPORT_TOTAL_BYTES * 2) {
    throw new Error(`ZIP file exceeds size limit (${Math.round(MAX_IMPORT_TOTAL_BYTES / 1024 / 1024)} MB).`);
  }
  const zip = await JSZip.loadAsync(file);
  const entries = Object.values(zip.files).filter((f) => !f.dir);
  const imported: ArtifactFile[] = [];
  let totalBytes = 0;

  for (const entry of entries) {
    const cleanPath = normalizePath(entry.name);
    if (!cleanPath || cleanPath.includes('node_modules/') || cleanPath.startsWith('.git/')) continue;
    if (!isTextFile(cleanPath)) continue;
    if (imported.length >= MAX_IMPORT_FILES) {
      throw new Error(`Import exceeds maximum file count limit (${MAX_IMPORT_FILES} files).`);
    }
    const content = await entry.async('string');
    totalBytes += content.length;
    if (totalBytes > MAX_IMPORT_TOTAL_BYTES) {
      throw new Error(`Imported text content exceeds ${Math.round(MAX_IMPORT_TOTAL_BYTES / 1024 / 1024)} MB limit.`);
    }
    imported.push({ path: cleanPath, content, updatedAt: Date.now() });
  }
  return imported;
}

export async function importPublicGithubRepo(repoUrl: string): Promise<ArtifactFile[]> {
  const match = repoUrl.trim().match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  if (!match) {
    throw new Error('Enter a valid public GitHub repository URL (e.g. https://github.com/owner/repo).');
  }
  const owner = match[1];
  const repo = match[2].replace(/\.git$/, '');

  const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
  if (!repoRes.ok) {
    throw new Error(`GitHub repo lookup failed (HTTP ${repoRes.status}). Make sure it is public.`);
  }
  const repoMeta = (await repoRes.json()) as { default_branch?: string };
  const branch = repoMeta.default_branch || 'main';

  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`
  );
  if (!treeRes.ok) {
    throw new Error(`Failed to read GitHub file tree (HTTP ${treeRes.status}).`);
  }
  const treeData = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string; size?: number }>;
  };

  const blobs = (treeData.tree ?? []).filter(
    (item) =>
      item.type === 'blob' &&
      isTextFile(item.path) &&
      !item.path.includes('node_modules/') &&
      (item.size ?? 0) < 250_000
  );

  if (blobs.length > MAX_IMPORT_FILES) {
    throw new Error(`Repository has ${blobs.length} text files, exceeding the ${MAX_IMPORT_FILES}-file limit.`);
  }

  const imported: ArtifactFile[] = [];
  let totalBytes = 0;

  for (const blob of blobs) {
    const rawRes = await fetch(
      `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${blob.path}`
    );
    if (!rawRes.ok) continue;
    const content = await rawRes.text();
    totalBytes += content.length;
    if (totalBytes > MAX_IMPORT_TOTAL_BYTES) {
      throw new Error(`Repository content exceeds ${Math.round(MAX_IMPORT_TOTAL_BYTES / 1024 / 1024)} MB limit.`);
    }
    imported.push({ path: normalizePath(blob.path), content, updatedAt: Date.now() });
  }

  return imported;
}
