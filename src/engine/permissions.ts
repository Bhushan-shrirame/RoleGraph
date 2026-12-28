import type { NodeConfig } from '../types/factory';
import type { TasksManifest } from '../types/run';

export function normalizePath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').trim();
}

export function isSafeRelativePath(rawPath: string): boolean {
  const norm = normalizePath(rawPath);
  if (!norm) return false;
  if (norm.includes('..')) return false;
  return true;
}

export function matchesAllowedPattern(filePath: string, pattern: string): boolean {
  const normFile = normalizePath(filePath);
  const normPat = normalizePath(pattern);
  if (!normFile || !normPat) return false;
  if (normFile === normPat) return true;
  if (pattern.endsWith('/')) {
    return normFile.startsWith(normPat);
  }
  return normFile.startsWith(`${normPat}/`);
}

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
}

export function checkWritePermission(
  rawPath: string,
  node: NodeConfig,
  tasksManifest?: TasksManifest | null
): PermissionCheckResult {
  if (!isSafeRelativePath(rawPath)) {
    return { allowed: false, reason: `Unsafe path "${rawPath}" rejected.` };
  }

  const normPath = normalizePath(rawPath);
  const allowedByNode = node.allowedWritePaths.some((pat) =>
    matchesAllowedPattern(normPath, pat)
  );

  if (!allowedByNode) {
    return {
      allowed: false,
      reason: `Node "${node.name}" is not permitted to write "${normPath}". Allowed: ${node.allowedWritePaths.join(', ') || 'none'}.`,
    };
  }

  // Parallel SDE ownership check via tasks.json
  if (tasksManifest && tasksManifest.tasks.length > 0 && node.category === 'sde') {
    const owners = new Set<string>();
    for (const task of tasksManifest.tasks) {
      if (task.files.some((f) => matchesAllowedPattern(normPath, f) || normalizePath(f) === normPath)) {
        owners.add(task.assigneeNodeId);
      }
    }
    if (owners.size > 0 && !owners.has(node.id)) {
      return {
        allowed: false,
        reason: `File "${normPath}" is assigned in tasks.json to ${Array.from(owners).join(', ')}, not "${node.id}".`,
      };
    }
  }

  return { allowed: true };
}
