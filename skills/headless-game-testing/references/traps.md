# Traps

1. **"Thirty seconds of play" take ten minutes.** The test waits for `requestAnimationFrame` under software rendering. → `sim()` without drawing, then ~10 real frames.
2. **Stepping from outside is slow.** Every `evaluate(step)` is a round trip plus a draw. → Pass the count or the seconds into the page.
3. **The picture shows an old state.** After `sim()` nothing has been drawn; the canvas keeps the last frame. → `show(2)` before every screenshot, also for pause and result screens.
4. **The copy of the canvas is black.** Without `preserveDrawingBuffer` the buffer is cleared after the task in which it was drawn. → Draw and copy in the same task.
5. **Screenshots time out only on the busy machine.** `page.screenshot()` waits for a compositor frame. → Copy the canvas; use page screenshots only for HTML.
6. **A red test, green the next time.** Fixed waits. → Wait for states (`waitForFunction`), never for milliseconds; print the load with every time limit.
7. **Levels are "balanced", players rage.** The bot reacts in 0 ms. → references/bots.md.
8. **The bot trembles and is perfect.** Its error is drawn anew every frame and averages out. → One error per decision.
9. **Things happen after the end of a run, or during pause.** `setTimeout` in game code. → Timers in game time, cleared at every start.
10. **Two runs with the same seed differ.** Somewhere the rules use `Math.random`, the wall clock, the size of the window or the order of a `Set` filled by loading time. → One seeded generator; compare `info()` after 10, 100 and 1000 steps to find the first difference.
11. **Resume works in the test and not for players.** The test resumes inside the same page. → Really reload; and resume from a save that was made in the middle of the action, not at the start.
12. **The demo answers for the player.** A bot plays behind the title menu. The player opens the shop there and it buys things by itself; the settings are not saved; achievements are missing. Cause: one flag `demo` means both "a bot is playing" and "nothing here is real". → Keep a second question, *whose hand is this?*: mark everything that starts from a trusted click as the player's until its promise settles; let only things without such a hand count as demo. While a dialog opened by the player is up, freeze the demo.
13. **Menu tests press nothing.** The bot is still on and dialogs close by themselves. → `bot(false)` before testing menus.
14. **`page.tap()` works, dragging does not.** → Send `touchStart`, `touchMove`, `touchEnd` through the DevTools protocol (`Input.dispatchTouchEvent`).
15. **After ten restarts everything is slow.** `start()` adds meshes, listeners or audio nodes and nobody removes them. → Compare counters after 1 and after 10 restarts.
