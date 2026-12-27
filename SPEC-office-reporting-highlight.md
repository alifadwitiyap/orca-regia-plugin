# Spec Delta — Office Map reporting highlight V1

Status — Implemented

## Objective

From the narrow Regia sidebar, an operator can trace a Worker to its Supervisor, or scan a Supervisor’s direct Workers, within three seconds of pointing at or focusing an avatar. The Office keeps its pixel-art style.

## Current behavior

The [Office Map](README.md) shows Supervisor and Worker role markers and draws relationship lines between resolved endpoints. The Office renderer in `panel/viste.js` supplies the avatars and lines, `panel/regia.css` styles them, and `panel/regia.js` handles panel interactions and tooltips.

## Interaction

| Input | Avatars emphasized | Reporting lines emphasized |
| --- | --- | --- |
| Hover or keyboard-focus a Supervisor | The Supervisor and all direct Workers shown on the map, including idle Workers on the sofa | Each link from that Supervisor to a displayed direct Worker |
| Hover or keyboard-focus a Worker | The Worker and its direct Supervisor, if shown on the map | The single link between them, when both endpoints are shown |
| Point at empty space or leave the map | Default map, or the highlight for the avatar that still has keyboard focus | Default lines, or the lines for the focused avatar |
| Hover or focus an avatar with no known relationship | Default map | Default lines |

A hovered avatar takes precedence over a keyboard-focused avatar. Moving between avatars replaces the highlight as one update. Leaving an avatar restores any keyboard highlight still in effect. Switching out of Map, removing the source avatar through filtering, or losing both hover and focus clears the highlight.

## Visual and data requirements

- Emphasize reporting lines and avatar outlines within their existing bounds. Apply a light dim to unrelated avatars and lines. Keep role markers, avatar labels, and the `?` and `!` status indicators readable in light and dark themes.
- Preserve avatar dimensions, positions, hit areas, and room geometry during the interaction. Preserve status colors, click actions, and current keyboard tab order.
- Use direct reporting relationships already known to the Office. Match agents by their existing identities, including when display names repeat. Message activity and shared room membership carry their existing meanings.
- On hover or focus, the Worker tooltip names its known Supervisor, including when a filter hides the Supervisor or scrolling places it outside the viewport. Keep the current filters and scroll position. With a known but hidden Supervisor, emphasize the Worker alone.
- Keep the emphasis stationary. Any fade respects reduced-motion preferences. When Office data refreshes, reflect the current relationships for the hovered or focused avatar and clear stale emphasis when the source disappears.

## Verification

From the repository root, run the validation and test commands documented in the README after implementation.

```powershell
orca plugin validate . --json
orca plugin test . --json
orca plugin dev load . --json
```

In the live Orca app, open **Regia → Office → Map**. Check the narrow sidebar and wide layout, in light and dark themes. Use a scene with two Supervisors, several Workers including an idle Worker, and a cross-room relationship.

1. Hover a Supervisor. Trace every visible direct Worker within three seconds, including the idle Worker. The other Supervisor and their Workers stay legible with subdued emphasis.
2. Hover one Worker. Trace their Supervisor within three seconds. Sibling Workers receive the same subdued emphasis as other unrelated avatars.
3. Hide a known Supervisor with a filter, then repeat with the Supervisor displayed below the fold. In both cases, read the Supervisor’s name in the Worker tooltip with the existing scroll position and filters.
4. Hover an avatar without a known relationship, move across related avatars, then move off the map. Check that emphasis follows the active avatar and clears. Repeat while data refreshes and after switching away from Map.
5. Repeat with Tab and Shift+Tab, including pointer-over-keyboard precedence. Confirm existing activation still opens the card or terminal. Verify the avatar bounds stay fixed and the `?` and `!` indicators remain readable throughout.

## Scope

V1 covers transient reporting highlights and the Worker’s Supervisor tooltip in Office Map. Persistent selection, touch-specific gestures, Office List, the Hierarchy view, and changes to reporting data are outside this delta.
