# Judging pictures

## Which moments

Title · 2 s after the start · normal play at 20–30 s · the busiest moment (measure it: the most objects during the run) · each world or theme once · the climax · shop or level list · pause · result. Then the title, one play picture and the result on a phone, upright and sideways. About a dozen pictures; more are not looked at.

Put them on sheets of 4–6 (`montage *.jpg -tile 3x2 -geometry 640x360+4+4 sheet.png`): differences and repetitions show at once, and one sheet costs an agent as much as one picture.

## Questions, always the same ones

1. What is the player, what is the threat, what is the goal? Answer within one second, in grey as well as in colour.
2. Which third of the picture is empty or dirty? Is there bare ground, a visible end of the world, a stretched texture?
3. Is every text readable, inside its box, away from thumbs and from the notch?
4. Does something important sit under the HUD?
5. Would the picture look the same in another game? What is the one thing people would tell a friend about?
6. Name the three weakest things. Repair them. Look again.

## Measurements that replace the eye

| what | how | healthy |
|---|---|---|
| blank picture | standard deviation of brightness of a 64×64 copy | > 2 of 255; normal play 25–60 |
| too dark, too bright | mean brightness; share of pixels under 8 and over 250 | mean 40–150; under 35 % black unless the design asks for it; under 5 % burnt out |
| player visible | mean brightness and hue of the player's rectangle against a ring around it | ≥ 40 of 255 difference in brightness, or ≥ 60° in hue at saturation > 0.4 |
| text readable | contrast ratio (WCAG) of the text colour against the 90th percentile of the background behind it | ≥ 4.5, large figures ≥ 3 |
| text fits | `scrollWidth > clientWidth` on every element, in the longest language | never |
| overlaps | rectangles of all visible controls and texts, pairwise | no intersection |
| touch | rectangle of each button | ≥ 44×44 px, ≥ 8 px apart |
| movement | mean difference of two pictures 0.5 s apart | > 1 of 255, or the background is dead |
| flicker | share of pixels that change by > 60 between two frames of a paused game | < 0.1 % |
| flashes | full-screen brightness jumps > 10 % | at most 3 per second |

## Finding out what paints a pixel

A strange streak in the picture? Hide the objects of the scene one after another (binary search over the list), redraw, and compare the suspicious rectangle. Twelve drawings find one object among four thousand. This is quicker than reading shaders.
