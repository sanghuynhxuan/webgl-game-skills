# Grading puzzles by what a person has to see

## Method

1. List the techniques that people use for this puzzle, easiest first. Easy = visible without notes, in one area, about one object.
2. Write each as a pure function `(grid, notes) → [steps]` that returns **all** steps it sees. A step names what it sets, what it rules out and which cells to look at.
3. Solve: always the lowest rung that yields something. Highest rung used = level. Solver stuck = "needs trial and error": do not publish it as a logic puzzle.
4. Effort inside a level: Σ weight / √min(4, visible steps). One hidden needle costs twice as much as one of four.
5. `narrow` = the tightest moment that brings a digit. A relaxed level should never have fewer than two.
6. The same functions are the hint system. First press: show `look`. Second press: show the step. Mistakes come first: comparing with the solution is fair when the player asks for help.

Order the *units* the way eyes work: boxes before rows before columns. Test rows first and easy grids are labelled medium.

## Ladders

| puzzle | rungs, easiest first |
|---|---|
| Sudoku | only place in a box · only place in a line · only digit for a cell · box against line · pair · triple · X-wing |
| Nonogram | full or empty line · overlap of leftmost and rightmost fit in one line · complete line solving · contradiction one step ahead |
| Queens / star battle | row, column or region with one free cell · region inside one line · two regions in two lines · what would block a region completely |
| Binary grid (0/1) | two alike in a row · gap between two alike · line has all its zeros · comparing two nearly full lines |
| Minesweeper | number satisfied or equal to its free neighbours · difference of two overlapping numbers · counting the rest · guess (forbid it) |
| Sliding and pushing | no ladder: length, decisions, tempting mistakes, lost states (see `explore.mjs`) |

Nonogram line solver: dynamic programming over (cell, block) from the left and from the right; a cell is certain when only one colour fits any arrangement. Linear in cells × blocks.

## Generating to a level

- Start from a full random solution, remove clues in symmetric pairs, keep a removal only if the ladder up to the wished rung still solves it. Unique for free.
- The label is measured at the end. If it is lower than the wish, take the next draft; after 60, hand over the closest and show its true level.
- Hard levels are rare: of 30 seeds that asked for level 5, 14 gave it. Produce them ahead of time, or keep a pool sorted by measured level.
- A minimum number of givens (`clues`) makes a puzzle friendlier without changing its level.

## Calibrating with people

- Log per level: solved or left, seconds, hints, mistakes. The median time should rise from label to label by about a half; if two labels have the same median, merge them.
- One weight per technique is enough. Fit `log(time)` to the counts of each rung with least squares; keep the order of the ladder even when the fit disagrees by little.
- Different techniques are hard for different people: show the name of the hardest technique next to the level. It also makes a natural lesson plan.

## Details that decide

- Trap we fell into: two levels gave the same puzzles. Digging stopped at the wished number of givens although the wished rung had not been needed yet. Go on removing until the rung is reached.
- Counting solutions: always branch on the cell with the fewest candidates. A grid with 17 givens: 8,070 positions, 3 ms. With the first empty cell instead, 30 million positions and 5 s were not enough.
- A hint comes from the ladder. Setting the first empty cell from the solution is true and useless; keep the solution for mistakes and for the end of the ladder.
