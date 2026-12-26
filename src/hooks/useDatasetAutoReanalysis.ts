import { useEffect, useRef, useState } from 'react';
import { runAnalysisEngine } from '../analysis/engine';
import { useDashboardStore, useDatasetStore } from '../store/store';
import { DatasetRecord } from '../types/analytics';

interface AutoReanalysisState {
  refreshKey: number;
  lastReanalyzedAt: string | null;
  isReanalyzing: boolean;
}

/**
 * Listens for record/cell mutations in the dataset store and automatically
 * re-runs the local analysis pipeline, syncing all linked dashboards and
 * refreshing the dashboard view.
 */
export function useDatasetAutoReanalysis(targetDatasetId?: string): AutoReanalysisState {
  const [state, setState] = useState<AutoReanalysisState>({
    refreshKey: 0,
    lastReanalyzedAt: null,
    isReanalyzing: false,
  });

  const processingIdsRef = useRef<Set<string>>(new Set());

  const targetDataset = useDatasetStore((s) =>
    targetDatasetId ? s.datasets.find((d) => d.id === targetDatasetId) : undefined
  );
  const currentAnalyzedAt = targetDataset?.analysis?.analyzedAt ?? null;

  // Refresh the consumer view whenever the target dataset's analysis completes
  useEffect(() => {
    if (!currentAnalyzedAt) return;
    setState((prev) => {
      if (prev.lastReanalyzedAt === currentAnalyzedAt) return prev;
      return {
        refreshKey: prev.refreshKey + 1,
        lastReanalyzedAt: currentAnalyzedAt,
        isReanalyzing: false,
      };
    });
  }, [currentAnalyzedAt]);

  useEffect(() => {
    const processPendingDatasets = (datasets: DatasetRecord[]) => {
      const candidates = targetDatasetId
        ? datasets.filter((d) => d.id === targetDatasetId)
        : datasets;

      for (const ds of candidates) {
        const dataRev = ds.dataRevision ?? 1;
        const analyzedRev = ds.lastAnalyzedRevision ?? 1;

        if (dataRev > analyzedRev && !processingIdsRef.current.has(ds.id)) {
          processingIdsRef.current.add(ds.id);
          setState((prev) => ({ ...prev, isReanalyzing: true }));

          try {
            const nextAnalysis = runAnalysisEngine({
              sampleRows: ds.sampleRows,
              totalRows: ds.totalRows,
              columnNames: ds.columns.map((c) => c.name),
            });

            useDatasetStore
              .getState()
              .updateDatasetAnalysis(ds.id, nextAnalysis, dataRev);
            useDashboardStore
              .getState()
              .syncAnalysisForDataset(ds.id, nextAnalysis, ds.totalRows);

            setState((prev) => ({
              refreshKey: prev.refreshKey + 1,
              lastReanalyzedAt: nextAnalysis.analyzedAt,
              isReanalyzing: false,
            }));
          } finally {
            processingIdsRef.current.delete(ds.id);
          }
        }
      }
    };

    // Process immediately on mount in case a mutation occurred before subscribing
    processPendingDatasets(useDatasetStore.getState().datasets);

    // Subscribe directly to Zustand dataset store updates
    const unsubscribe = useDatasetStore.subscribe((nextState, prevState) => {
      if (nextState.datasets !== prevState.datasets) {
        processPendingDatasets(nextState.datasets);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [targetDatasetId]);

  return state;
}
