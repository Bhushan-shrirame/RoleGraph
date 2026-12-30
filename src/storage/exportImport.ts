import type { Factory } from '../types/factory';
import type { ArtifactFile, RunLogEntry, RunState } from '../types/run';
import {
  appendLog,
  getArtifactsForRun,
  getLogsForRun,
  listRunsForFactory,
  saveArtifact,
  saveFactory,
  saveRun,
} from './db';

export interface RoleGraphExportBundle {
  version: 1;
  exportedAt: number;
  factory: Factory;
  runs: Array<{
    run: RunState;
    logs: RunLogEntry[];
    artifacts: ArtifactFile[];
  }>;
}

export async function exportFactoryBundle(factory: Factory): Promise<RoleGraphExportBundle> {
  const runs = await listRunsForFactory(factory.id);
  const fullRuns = await Promise.all(
    runs.map(async (run) => ({
      run,
      logs: await getLogsForRun(run.id),
      artifacts: await getArtifactsForRun(run.id),
    }))
  );
  return {
    version: 1,
    exportedAt: Date.now(),
    factory,
    runs: fullRuns,
  };
}

export async function importFactoryBundle(
  bundle: RoleGraphExportBundle,
  ownerId = 'guest'
): Promise<{ factory: Factory; importedRuns: number }> {
  if (!bundle || bundle.version !== 1 || !bundle.factory?.id || !Array.isArray(bundle.factory.nodes)) {
    throw new Error('Invalid RoleGraph export bundle format.');
  }

  const newFactoryId = crypto.randomUUID();
  const importedFactory: Factory = {
    ...bundle.factory,
    id: newFactoryId,
    ownerId,
    name: `${bundle.factory.name} (Imported)`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await saveFactory(importedFactory);

  let importedRuns = 0;
  for (const item of bundle.runs ?? []) {
    const newRunId = crypto.randomUUID();
    const run: RunState = {
      ...item.run,
      id: newRunId,
      factoryId: newFactoryId,
      status: item.run.status === 'running' ? 'paused' : item.run.status,
    };
    await saveRun(run);
    for (const log of item.logs ?? []) {
      await appendLog({ ...log, id: crypto.randomUUID(), runId: newRunId });
    }
    for (const art of item.artifacts ?? []) {
      await saveArtifact(newRunId, art);
    }
    importedRuns++;
  }

  return { factory: importedFactory, importedRuns };
}
