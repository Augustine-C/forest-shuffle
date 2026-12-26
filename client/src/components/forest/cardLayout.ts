// A tree and its four exposed half-cards span two card widths and heights.
export const plotRatio = 217 / 140;
export const nativeWidth = 280;

export function cardLayout(width: number, height: number, count: number, overview: boolean, manualWidth?: number) {
  const n = Math.max(1, count);
  const compact = width < 650 || (overview && height < 360);
  // Preserve the full overview even on a short screen with many saplings.
  const dense = overview && width * height < n * 2300;
  const rowGap = dense ? 4 : compact ? 10 : 14;
  const spacing = dense ? 4 : overview ? 8 : compact ? 12 : 24;
  const caption = dense ? 18 : compact ? 26 : 28;
  const maxWidth = Math.max(1, width - 12);
  const maxHeight = Math.max(1, height - 12);
  const across = (cols: number) => (maxWidth + spacing) / cols - spacing;
  const down = (rows: number) => ((maxHeight + rowGap) / rows - rowGap - caption) / plotRatio;

  // Balance the rows by width alone. Opening a payment prompt must not move
  // the tree a player just chose to a different column.
  const target = manualWidth ?? (compact ? 138 : 182);
  const capacity = Math.max(1, Math.floor((maxWidth + spacing) / (target + spacing)));
  const rows = Math.ceil(n / capacity);
  let columns = Math.ceil(n / rows);
  let size = Math.min(manualWidth ?? 330, across(columns));

  if (overview) {
    // Fit the whole forest, testing every row break including partial rows.
    size = 0;
    for (let cols = 1; cols <= n; cols++) {
      const fit = Math.min(across(cols), down(Math.ceil(n / cols)), 330);
      if (fit > size) {
        size = fit;
        columns = cols;
      }
    }
  } else if (!manualWidth) {
    // Fit whole rows where possible. Allow vertical scrolling before the
    // exposed side of a card becomes too narrow to tap.
    const minimum = Math.max(100, Math.min(compact ? 122 : 116, down(1)));
    const rowHeight = minimum * plotRatio + caption + rowGap;
    const visibleRows = Math.max(maxHeight < 300 ? 1 : 2, Math.floor((maxHeight + rowGap) / rowHeight));
    size = Math.min(size, Math.max(minimum, down(Math.min(rows, visibleRows))));
  }

  const plot = Math.max(1, Math.floor(size));
  const room = (maxWidth - columns * plot) / Math.max(1, columns - 1);
  const columnGap = Math.floor(Math.min(room, plot * (compact ? .2 : .52), compact ? 36 : 88));
  return { plot, columns, rowGap, columnGap, caption, width: columns * plot + (columns - 1) * columnGap };
}
