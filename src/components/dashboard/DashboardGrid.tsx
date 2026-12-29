import { useCallback, useMemo } from 'react';
import {
  Layout,
  ResponsiveGridLayout,
  ResponsiveLayouts,
  useContainerWidth,
} from 'react-grid-layout';
import {
  ColumnProfile,
  DataRow,
  GridLayoutItem,
  ResponsiveLayoutMap,
  WidgetConfig,
} from '../../types/analytics';
import { ChartWidget } from '../charts/ChartWidget';

interface DashboardGridProps {
  datasetName?: string;
  widgets: WidgetConfig[];
  layouts: ResponsiveLayoutMap;
  filteredRows: DataRow[];
  allSampleRows: DataRow[];
  totalDatasetRows: number;
  totalSampleRows: number;
  columns: ColumnProfile[];
  isFiltered: boolean;
  isEditable: boolean;
  timeGranularity?: 'auto' | 'day' | 'month' | 'year';
  activeCategoricalFilters?: Record<string, string[]>;
  onCrossFilter?: (column: string, value: string) => void;
  onUpdateCell?: (rowIndex: number, column: string, value: string) => void;
  onSaveRow?: (rowIndex: number, updatedValues: Record<string, string>) => void;
  onAddRow?: (newRow: DataRow) => void;
  onDeleteRow?: (rowIndex: number) => void;
  onExpandWidget?: (widget: WidgetConfig) => void;
  onLayoutsChange: (nextLayouts: ResponsiveLayoutMap) => void;
  onEditWidget: (widget: WidgetConfig) => void;
  onRemoveWidget: (widgetId: string) => void;
}

const BREAKPOINTS = { lg: 1024, md: 768, sm: 480, xs: 0 };
const COLS = { lg: 12, md: 8, sm: 4, xs: 2 };

function toMutableItems(items: Layout | undefined, fallback: GridLayoutItem[]): GridLayoutItem[] {
  if (!items || items.length === 0) return fallback;
  return items.map((it) => ({
    i: it.i,
    x: it.x,
    y: it.y,
    w: it.w,
    h: it.h,
    minW: it.minW,
    minH: it.minH,
  }));
}

export function DashboardGrid({
  datasetName,
  widgets,
  layouts,
  filteredRows,
  allSampleRows,
  totalDatasetRows,
  totalSampleRows,
  columns,
  isFiltered,
  isEditable,
  timeGranularity,
  activeCategoricalFilters,
  onCrossFilter,
  onUpdateCell,
  onSaveRow,
  onAddRow,
  onDeleteRow,
  onExpandWidget,
  onLayoutsChange,
  onEditWidget,
  onRemoveWidget,
}: DashboardGridProps) {
  const { width, containerRef, mounted } = useContainerWidth({
    initialWidth: 1120,
    debounceTimeout: 40,
  });

  const handleLayoutChange = useCallback(
    (_currentLayout: Layout, allLayouts: ResponsiveLayouts<string>) => {
      onLayoutsChange({
        lg: toMutableItems(allLayouts.lg, layouts.lg),
        md: toMutableItems(allLayouts.md, layouts.md),
        sm: toMutableItems(allLayouts.sm, layouts.sm),
        xs: toMutableItems(allLayouts.xs, layouts.xs),
      });
    },
    [layouts, onLayoutsChange]
  );

  const rglLayouts = useMemo<ResponsiveLayouts<'lg' | 'md' | 'sm' | 'xs'>>(
    () => ({
      lg: layouts.lg,
      md: layouts.md,
      sm: layouts.sm,
      xs: layouts.xs,
    }),
    [layouts]
  );

  return (
    <div ref={containerRef} className="w-full min-h-[320px]">
      {mounted && (
        <ResponsiveGridLayout
          width={width}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          layouts={rglLayouts}
          rowHeight={82}
          margin={[16, 16]}
          containerPadding={[0, 0]}
          dragConfig={{
            enabled: isEditable,
            handle: '.drag-handle',
            cancel: 'button,input,select,textarea,a',
          }}
          resizeConfig={{
            enabled: isEditable,
            handles: ['se'],
          }}
          onLayoutChange={handleLayoutChange}
        >
          {widgets.map((widget) => (
            <div key={widget.id} className="h-full w-full">
              <ChartWidget
                widget={widget}
                datasetName={datasetName}
                filteredRows={filteredRows}
                allSampleRows={allSampleRows}
                totalDatasetRows={totalDatasetRows}
                totalSampleRows={totalSampleRows}
                columns={columns}
                isFiltered={isFiltered}
                isEditable={isEditable}
                timeGranularity={timeGranularity}
                activeCategoricalFilters={activeCategoricalFilters}
                onCrossFilter={onCrossFilter}
                onUpdateCell={onUpdateCell}
                onSaveRow={onSaveRow}
                onAddRow={onAddRow}
                onDeleteRow={onDeleteRow}
                onExpand={onExpandWidget}
                onEdit={onEditWidget}
                onRemove={onRemoveWidget}
              />
            </div>
          ))}
        </ResponsiveGridLayout>
      )}
    </div>
  );
}
