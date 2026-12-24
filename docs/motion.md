# Motion

One system: tokens and classes in `src/motion.css`, small pieces in `src/shared/motion/`. A screen plugs in; it does not invent its own timing.

## Use it

| You have | Use |
| --- | --- |
| A list whose rows come and go | `motion-list` on the parent. `<ListMotion />` (mounted once in `App.tsx`) does the rest. `data-leave="right"` or `"left"` on a row sets the side it leaves to |
| A choice between a few options | `segmented` + `segment-active`, or `glide` + `glide-active`: the chip slides by itself |
| A figure that changes | `<Rolling value="…" />`, for a few key figures only |
| A progress bar | `<MeterFill percent={…} />` |
| A section that opens | `<Collapse open={…}>` |
| A tick | `<DrawnCheck />` |
| A dialog | `<Modal>`: on phones it is a sheet that follows the finger |
| Loading | `<Skeleton />` |
| A chart | `chart-bar`, `chart-row`, `chart-line` (with `pathLength={1}`), `chart-late`, `chart-cell` |
| Undo in a toast | nothing: a toast with an action shows the time running out |

## Rules

- Motion answers an action or shows a change. Nothing loops for decoration.
- Nothing enters from further than 12 px sideways: more makes the page wider than the phone.
- Never put a transform on the page wrapper: the Start / End bar inside it is `position: fixed`.
- A moment nobody can see is wasted: the publish wave waits until the grid is on screen.
- Cascades step by 28 ms and stop after 8 items. Lists over 80 rows do not move.
- Rows slide at full size, so touch targets keep their size.
- No `backdrop-filter` on cards on phones. Sheets and menus are opaque there instead.
- No large `blur-*` filter behind the app: soft lights are gradients (`ambient-orb`). In a Home Screen app iOS samples the colours behind fixed bars whenever they change, and draws a blur there on the processor: 120 px froze the phone menu for seconds. A Safari tab does not show it; check in the simulator, added to the Home Screen.
- While a new theme opens, browsers drop backdrop blur. A see-through bar that is fixed over the page needs `data-frosted-bar`; a full-screen sheet must be opaque.
- Reduced motion: CSS is switched off globally in `index.css`. Code that calls `element.animate` must ask `canAnimate()` first.
- An old browser without anchor positioning or `@starting-style` gets the same screen without the movement.
