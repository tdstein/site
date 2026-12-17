# Matching the corgi’s size to the knot

Scale the whole `#corgi` group in [`run()`][run] according to the rib it is passing. Keep the [`#ribs` mask][mask] and the existing `#bridge` timing. They already hide the dog at underpasses. The missing depth cue is size. The current transform only translates and rotates the dog. [SVG painting order][paint] and [masking][masking] control what shows through.

## Where to grow and shrink

The [180 ellipses][ribs] encode relative depth in drawing order. Each pair below shares a center, so the dog's screen position alone cannot distinguish the two passes.

| Center in SVG units | Far step | Near step |
| --- | ---: | ---: |
| (96.5, 84.1) | 0 | 90 |
| (24.6, −125.6) | 60 | 150 |
| (−121.1, 41.5) | 120 | 30 |

Use `z = -Math.cos(6 * Math.PI * u / 180)` for fractional **route index** `u`. This gives three cycles per lap, with minima at the far steps and maxima at the near steps. To check the intermediate [drawing order][ribs], take `r = step % 60` for each ellipse in document order. Across all 180 ribs, `Math.min(r, 60 - r)` increases from 0 to 30 without decreasing. The [route][route] counts backward from step 0, which leaves the cosine unchanged.

Start with `scale = 1 + 0.25 * z` for a range of 0.75× to 1.25×. This borrows the [orbiting eyes’ scale coefficient][eyes]. The knot has no explicit 3D coordinates or perspective scale, so the curve and amplitude are design choices. Check the ears and paws at maximum size.

## Convert distance to rib position

[`getPointAtLength()`][geometry] samples by distance. The [route’s line segments][route] have unequal lengths. Step 150 is 226.65 units into the lap, while a cosine driven directly by lap distance would peak at 293.14 units, near step 144. Keep the current acceleration and tangent. Interpolate between the two surrounding ribs to get the scale.

Run this check in the homepage console using the existing [`route` and `lap`][route]. It includes the closing segment from step 1 to 0.

```js
const points = route.map(disc => disc.transform.baseVal.getItem(0).matrix);
const lengths = [0];
points.forEach(({e, f}, i) => {
    const next = points[(i + 1) % points.length];
    lengths.push(lengths[i] + Math.hypot(next.e - e, next.f - f));
});
console.log(route[30].dataset.step, lengths[30], lap / 6, lengths.at(-1));
// Approximately 150, 226.65, 293.14, 1758.83
```

Build that table once alongside the track. For each [wrapped distance][run], use the following calculation. Normalizing by `lap` keeps the table aligned with the browser’s [computed path length][geometry].

```js
const d = distance / lap * lengths.at(-1);
const i = lengths.findIndex(end => end > d) - 1;
const u = i + (d - lengths[i]) / (lengths[i + 1] - lengths[i]);
const z = -Math.cos(6 * Math.PI * u / route.length);
const scale = 1 + 0.25 * z;
dog.setAttribute("transform", `translate(${center.x} ${center.y}) rotate(${angle}) scale(${scale})`);
```

Putting `scale()` last keeps the [local origin on the track][transforms] and scales the [nested stride][run] with the body. The [escape code][escape] captures that scale in [`getScreenCTM()`][ctm]. Avoid applying it again on launch. Check for a smooth lap seam, all three overpasses and underpasses, escape from both sizes, the return to bed and [reduced motion][motion].

[ribs]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L456-L641
[mask]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L642-L674
[route]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L869-L885
[run]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L910-L945
[escape]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L962-L1023
[eyes]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L1025-L1036
[motion]: https://github.com/tdstein/site/blob/997395fb900f9964c272ab764302275016d33365/index.html#L1037-L1053
[paint]: https://www.w3.org/TR/SVG2/render.html#RenderingOrder
[masking]: https://www.w3.org/TR/css-masking-1/#propdef-mask-type
[geometry]: https://www.w3.org/TR/SVG2/types.html#InterfaceSVGGeometryElement
[transforms]: https://www.w3.org/TR/css-transforms-1/#transform-rendering
[ctm]: https://www.w3.org/TR/SVG2/types.html#__svg__SVGGraphicsElement__getScreenCTM
