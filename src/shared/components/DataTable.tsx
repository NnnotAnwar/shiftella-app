import type { ReactNode } from 'react';
import { Skeleton } from './Skeleton';
import { useMediaQuery } from '@shared/hooks/useMediaQuery';

/**
 * A single column definition for {@link DataTable}.
 *
 * By default the table renders as ONE real `<table>` on every breakpoint —
 * compact on phones, roomier on `sm+`. Layout is `table-fixed`: give the
 * secondary columns a fixed {@link Column.width} and leave exactly one (the
 * primary/identity column) without a width so it absorbs the remaining space.
 * Columns can drop off small screens with {@link Column.hideOnMobile}.
 *
 * With `mobileCards` the narrow layout is a list of cards instead: the primary
 * column on top, the actions column top-right, and EVERY other column —
 * including the `hideOnMobile` ones — as a labelled line underneath, wrapping
 * rather than truncating. Use it wherever a phone user must see all the data.
 */
export interface Column<T> {
  /** Stable identifier for the column (used as React key). */
  key: string;
  /** Header label. Leave empty for visual-only columns (avatars, actions). */
  header?: ReactNode;
  /** Renders the cell content for a row. */
  render: (row: T) => ReactNode;
  /** Horizontal alignment of the cell + header. Defaults to `left`. */
  align?: 'left' | 'right' | 'center';
  /** Fixed column width (Tailwind class, e.g. `w-20`). Omit on the one flexible column. */
  width?: string;
  /** Extra classes applied to the `<td>`. */
  className?: string;
  /** Extra classes applied to the `<th>`. */
  headerClassName?: string;
  /** Hide this column on small screens: `true` shows it from `sm` up, `'lg'` from `lg` up. */
  hideOnMobile?: boolean | 'lg';
  /** Optional footer cell (e.g. totals). If any column sets this, a `tfoot` renders. */
  footer?: ReactNode;
  /**
   * Card layout (`mobileCards`) only. `primary`: the card's heading (default:
   * the first column). `actions`: pinned top-right (default: key `actions`).
   * `skip`: leave out of the card — only for info the heading already shows.
   */
  card?: 'primary' | 'actions' | 'skip';
  /** Card layout: show the value without its header label (e.g. a self-explaining badge). */
  cardNoLabel?: boolean;
  /**
   * Card layout: what to show instead of `render` — e.g. an icon + value line,
   * a value that explains itself (an e-mail), so it needs no label. Implies `cardNoLabel`.
   */
  cardRender?: (row: T) => ReactNode;
  /** Card layout: position among the card's fields (lower first; default 0, then column order). */
  cardOrder?: number;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  /** Stable key for each row. */
  rowKey: (row: T) => string;
  isLoading?: boolean;
  /** Shown while `isLoading` and there are no rows yet. */
  loadingState?: ReactNode;
  /** Shown when there are no rows and not loading. */
  emptyState?: ReactNode;
  onRowClick?: (row: T) => void;
  /**
   * Below this breakpoint render cards instead of the table (see the Column
   * docs): `true`/`'sm'` = phones, `'lg'` = phones + tablets (use when columns
   * are `hideOnMobile: 'lg'`, so nothing is hidden anywhere).
   */
  mobileCards?: boolean | 'sm' | 'lg';
  /**
   * How a card lays out its fields. `meta` (default): self-explaining lines
   * under the heading (icons, badges, e-mails). `stats`: a grid of figures,
   * each value over its label — for rows that are mostly numbers.
   */
  cardStyle?: 'meta' | 'stats';
  /**
   * Indent the card's fields to line up with the heading's text, not its
   * avatar/icon (e.g. `pl-[2.625rem] sm:pl-[2.875rem]` for a size-8/size-9 avatar + gap-2.5).
   */
  cardInset?: string;
}

const ALIGN: Record<NonNullable<Column<unknown>['align']>, string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

// Compact on phones, roomier on sm+. `hideOnMobile` columns appear from sm up.
const cellPad = 'px-2 py-2 sm:px-3.5 sm:py-2.5';
const hidden = (h: Column<unknown>['hideOnMobile']) =>
  h === 'lg' ? 'hidden lg:table-cell' : h ? 'hidden sm:table-cell' : '';

/**
 * Responsive, generic data table. A single `table-fixed` `<table>` that always
 * fits its container (never scrolls sideways) — compact and monolithic — shared
 * across Overview and the admin panel. Centralizes the table chrome (rounded
 * container, header, dividers, hover, footer, loading/empty states) so feature
 * surfaces only declare columns.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading,
  loadingState,
  emptyState,
  onRowClick,
  mobileCards,
  cardStyle = 'meta',
  cardInset = '',
}: DataTableProps<T>) {
  // Loading with no rows yet: a caller-supplied state wins, otherwise show a
  // skeleton table (header + shimmer rows) so the layout doesn't jump.
  // Render ONE layout (not both with one CSS-hidden): no duplicate rows in the DOM.
  const cards = useMediaQuery(mobileCards === 'lg' ? '(max-width: 1023.98px)' : '(max-width: 639.98px)');
  const showSkeleton = isLoading && rows.length === 0;
  if (showSkeleton && loadingState) return <>{loadingState}</>;
  if (!showSkeleton && rows.length === 0) return <>{emptyState ?? null}</>;

  const hasFooter = !showSkeleton && columns.some((c) => c.footer !== undefined);
  if (mobileCards && cards && !showSkeleton) {
    return <DataCards columns={columns} rows={rows} rowKey={rowKey} onRowClick={onRowClick} showFooter={hasFooter} cardStyle={cardStyle} cardInset={cardInset} />;
  }

  return (
    <div className="glass rounded-2xl overflow-hidden">
      <table className="w-full table-fixed text-left border-collapse">
        <thead>
          <tr className="border-b border-ink/5 dark:border-white/6 bg-ink/2.5 dark:bg-white/3">
            {columns.map((col) => (
              <th
                key={col.key}
                title={typeof col.header === 'string' ? col.header : undefined}
                className={`${cellPad} text-eyebrow text-ink-soft dark:text-slate-400 truncate ${ALIGN[col.align ?? 'left']} ${col.width ?? ''
                  } ${hidden(col.hideOnMobile)} ${col.headerClassName ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="motion-list divide-y divide-ink/5 dark:divide-white/5 text-ink dark:text-slate-100">
          {showSkeleton
            ? Array.from({ length: 6 }).map((_, r) => (
                <tr key={`skeleton-${r}`}>
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`${cellPad} ${ALIGN[col.align ?? 'left']} ${col.width ?? ''} ${hidden(col.hideOnMobile)}`}
                    >
                      <Skeleton
                        className={`h-3.5 ${col.align === 'right' ? 'ml-auto' : ''} ${col.width ? 'w-12' : 'w-2/3'}`}
                      />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`transition-colors hover:bg-white/60 dark:hover:bg-white/4 ${onRowClick ? 'cursor-pointer' : ''
                }`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`${cellPad} ${ALIGN[col.align ?? 'left']} ${col.width ?? ''} ${hidden(col.hideOnMobile)
                    } ${col.className ?? ''}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasFooter && (
          <tfoot>
            <tr className="border-t border-ink/5 dark:border-white/6 bg-ink/2.5 dark:bg-white/3 text-ink dark:text-white">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`${cellPad} break-words ${ALIGN[col.align ?? 'left']} ${col.width ?? ''} ${hidden(col.hideOnMobile)
                    }`}
                >
                  {col.footer}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/**
 * The `mobileCards` layout: one card per row, nothing hidden or truncated.
 * Heading row = primary column + actions (top-right); fields below, either as
 * self-explaining meta lines or as a figures grid (`cardStyle`).
 */
function DataCards<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  showFooter,
  cardStyle,
  cardInset,
}: Pick<DataTableProps<T>, 'columns' | 'rows' | 'rowKey' | 'onRowClick'> & {
  showFooter: boolean;
  cardStyle: 'meta' | 'stats';
  cardInset: string;
}) {
  const primary = columns.find((c) => c.card === 'primary') ?? columns.find((c) => c.card !== 'actions' && c.card !== 'skip');
  const actions = columns.find((c) => c.card === 'actions') ?? columns.find((c) => c.key === 'actions' && c.card !== 'skip');
  const fields = columns
    .filter((c) => c !== primary && c !== actions && c.card !== 'skip')
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (a.c.cardOrder ?? 0) - (b.c.cardOrder ?? 0) || a.i - b.i)
    .map(({ c }) => c);
  const value = (c: Column<T>, row: T) => (c.cardRender ? c.cardRender(row) : c.render(row));
  const hasLabel = (c: Column<T>) => !c.cardNoLabel && !c.cardRender && !!c.header;

  // A figure: value on top, its label underneath in sentence case.
  const stat = (key: string, label: ReactNode, v: ReactNode) => (
    <div key={key} className="min-w-0">
      <div className="text-body-strong tabular-nums text-ink dark:text-white break-words">{v}</div>
      {label && <div className="text-caption text-ink-soft dark:text-slate-400">{label}</div>}
    </div>
  );

  const GRID = ['grid-cols-1', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4'];
  const grid = (n: number) => `grid ${GRID[Math.min(n, 4)]} gap-x-3 gap-y-2`;
  const body = (row: T) =>
    cardStyle === 'stats' ? (
      <div className={grid(fields.length)}>
        {fields.map((c) => stat(c.key, hasLabel(c) ? c.header : null, value(c, row)))}
      </div>
    ) : (
      <div className="flex flex-col gap-1 text-meta text-ink-soft dark:text-slate-400">
        {fields.map((c) => (
          <div key={c.key} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            {hasLabel(c) && <span className="shrink-0 text-caption">{c.header}:</span>}
            <span className="min-w-0 [overflow-wrap:anywhere]">{value(c, row)}</span>
          </div>
        ))}
      </div>
    );

  const footerCols = columns.filter((c) => c !== primary && c.footer !== undefined && c.footer !== null && c.footer !== '');

  return (
    <div className="motion-list glass rounded-2xl overflow-hidden divide-y divide-ink/5 dark:divide-white/5 text-ink dark:text-slate-100">
      {rows.map((row) => (
        <div
          key={rowKey(row)}
          onClick={onRowClick ? () => onRowClick(row) : undefined}
          className={`px-3 py-2.5 transition-colors hover:bg-white/60 dark:hover:bg-white/4 ${onRowClick ? 'cursor-pointer' : ''}`}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 break-words">{primary?.render(row)}</div>
            {actions && <div className="-my-1 -mr-1 shrink-0">{actions.render(row)}</div>}
          </div>
          {fields.length > 0 && <div className={`mt-1.5 ${cardInset}`}>{body(row)}</div>}
        </div>
      ))}
      {showFooter && (
        <div className="bg-ink/2.5 px-3 py-2.5 dark:bg-white/3">
          {/* The primary column's footer ("Total") heads the block. */}
          {primary?.footer != null && primary.footer !== '' && <div className="mb-1.5">{primary.footer}</div>}
          <div className={cardStyle === 'stats' ? grid(footerCols.length) : 'flex flex-wrap gap-x-4 gap-y-1 text-meta'}>
            {footerCols.map((c) =>
              cardStyle === 'stats' ? (
                stat(c.key, c.header, c.footer)
              ) : (
                <div key={c.key} className="flex flex-wrap items-baseline gap-x-1.5">
                  {c.header && <span className="text-caption text-ink-soft dark:text-slate-400">{c.header}:</span>}
                  <span className="min-w-0 break-words">{c.footer}</span>
                </div>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
