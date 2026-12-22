# Traps

1. **Everything looks flat and grey.** Lighting in sRGB, or ambient as strong as the sun. → Linear light, sun : sky about 5 : 1, warm sun against cool ambient.
2. **Shadow edges crawl when the camera moves.** The shadow area follows in fractions of a texel. → Round its centre in light space to whole texels.
3. **Striped shadows, or objects that float.** Depth bias too small, or too big. → Small polygon offset plus an offset of 1.5–4 texels along the normal, more at grazing angles.
4. **Bright, stretched shards on steep rocks.** A height field with vertical walls: the triangles are ten times as high as wide and their normals jump. → Build steep things around their own axis (rings that you displace), not as a height field.
5. **Thin objects flicker in the distance.** Smaller than a pixel. → Make them wider with distance and more transparent by the same factor; or drop them.
6. **Banding in dark skies.** 8 bits. → Add noise of ±0.5/255 after tone mapping.
7. **One pixel explodes into a white screen.** NaN or infinity goes through bloom. → Clamp the input of bloom; guard `normalize`, `pow`, `sqrt`, division.
8. **Dark outlines around sprites.** Straight alpha was filtered. → Premultiplied alpha everywhere, `blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`.
9. **A thin horizontal line through volumetric layers.** The camera is level with a slice and sees its edge. → Fade each slice by the angle to its plane.
10. **Shadows ignore wind and squash.** The depth pass uses a simpler vertex shader. → Same vertex code in both.
11. **Colours of a toy world turn brown.** ACES. → Neutral tone mapping.
12. **The first explosion stutters.** Its shader was compiled at that moment. → Warm up behind the loading bar.
13. **After ten restarts it is slow.** `start()` adds meshes that nobody removes. → Print buffers and textures after every restart.
14. **It works, then the picture is black after switching apps.** Context lost. → See phones.md.
15. **A comment ate the shader.** `//` inside a GLSL string that was joined into one line. → `/* */`, or keep line breaks.
16. **Glass hides what is behind it.** Transparent things wrote depth. → No depth writes in the transparent pass; draw back faces first, then front faces.
17. **The horizon shows a dark band** between the end of the ground and the sky. The sky function returns the ground colour below 0°. → Fog and background take the sky just *above* the horizon in the same direction.
18. **Mirrored parts are inside out.** Negative scale flips the winding. → Switch `frontFace` when the determinant is negative.
19. **Fine dark lines on slopes, only with ambient occlusion.** The half-size pass reads the depth of one texel and rebuilds the position at its own coordinate, half a texel beside it. → Move the coordinate to the middle of a texel first, `uv = (floor(uv * size) + 0.5) / size`, and use it for both.
