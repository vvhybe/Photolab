# photolab

A photo editor whose filters are plain arithmetic on the pixels.

**Use it: [photolab.vvhybe.app](https://photolab.vvhybe.app)**

![photolab's social card: a picture's red, green and blue pulled apart, beside its name and three sliders](public/og.png)

## What it does

- Opens on my photographs, with each one's title and roll, and a link to it on [vvhybe.com](https://vvhybe.com).
  Or open a picture of your own, or drop one anywhere on the page: it stays on your device.
- Brightness, contrast, saturation, grayscale (by BT.709 luma), sepia and invert, the red, green and blue channels,
  and two filters of my own: **swap** turns the channels round (red takes green, green takes blue, blue takes red),
  and **reflect** inverts them, turned the same way.
- Every filter is worked out here, pixel by pixel (`src/filters.ts`): no canvas filters, no libraries. Every change
  starts over from a copy of the original's pixels, so the original is never edited.
- Press and hold the picture, or the "hold to see the original" button with Space or Enter, to see the original;
  let go and the edit comes back. With a screen reader, voice control or a switch, which click rather than hold,
  the button turns the original on and off.
- The sliders stay where they are when you pick another picture, as they did in 2022, so one edit can be tried
  across a roll.
- Saves the whole picture, edited, up to 8192 px a side or 16 megapixels, named as 2022 named it: `name-PL`, in
  the picture's own type, so my photographs save as `.jpg` (a type the browser can't write saves as `.png`). Save
  an edit of one of my photographs if you like: the photograph stays mine.
- Night by default, paper when your device is in light mode. Installs to a home screen.

## What it kept, and what's new

I first built it in November 2022: three static files, a board with a blue edge and its name on it, the picture in
the middle, the sliders beside it in groups that fold, and swap and reflect with a gold dot each. Its filters were
already worked out by hand, grayscale already weighted by BT.709 luma, and every change already started over from
the original's pixels. That's still its signature, with the blue cloud to drop a picture on, and the `-PL` on a
saved file.

New since then: my photographs to start on, pressing and holding for the original, by pointer, touch or key, opening
a picture as well as dropping one, light mode, a rebuild in Vite, React and TypeScript, and tests. The filters are
tested on their own, and the browser tests read the canvas back to check every pixel is what the arithmetic says.

It keeps nothing now. 2022 kept your picture and your sliders in `localStorage`, which only held small pictures;
a picture you open here is gone when you leave.

The 2022 version is still here, untouched, at the [`original`](https://github.com/vvhybe/Photolab/tree/original)
tag.

## The photographs

My photographs aren't in this repository, and they aren't covered by its licence: they're all rights reserved. The
app reads their list from `https://vvhybe.com/art/photos.json` when it opens, and each picture from vvhybe.com,
which lets only photolab.vvhybe.app read them. It takes the list's `src`, the size the atelier shows (up to 1200 px
wide), and edits it at up to 1600 px a side; never the full-size photograph. It takes pictures only from
vvhybe.com's photographs, and gives up on the list after eight seconds.

Anywhere else (running it yourself, a preview, the tests) the photographs can't be read, and the app says so and
offers a picture of your own. The tests play vvhybe.com themselves, with a gradient drawn at test time.

## Run it

You need Node 24 and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:5173
```

Check it:

```sh
pnpm check                # lint, types, formatting
pnpm build && pnpm test   # unit tests, then Playwright against the build
```

The social card is drawn in `assets/og.svg` and rendered with [resvg](https://github.com/linebender/resvg):

```sh
resvg --skip-system-fonts --use-fonts-dir assets/fonts assets/og.svg public/og.png
```

The icon is 2022's logo, redrawn as vectors in `assets/icon.svg`; the icons in `public/` are rendered from it.

## Licence

The code is MIT. My photographs, the app icon and the vvhybe name and mark are not covered, and the fonts are under
the SIL Open Font License. The 2022 version at the `original` tag was published without a licence. See
[LICENSE](LICENSE) and [NOTICE](NOTICE).

---

[a vvhybe app](https://vvhybe.com)
