import { CloudUpload, Download, Eye, ImagePlus, RotateCcw } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { TYPES, stem } from "./files";
import { FILTERS, NEUTRAL, applyFilters, isNeutral, type FilterId, type Group, type Settings } from "./filters";
import { cx } from "./lib/cx";
import { PHOTOS_URL, readList, typeFromUrl, type Photo } from "./photos";
import { download, load, render, type Picture } from "./picture";

/*
 * photolab, as first built in 2022: a picture in the middle of a blue-edged board, the filters beside it,
 * worked out by hand over its pixels (filters.ts), two of them my own. Since then: it opens on my
 * photographs, fetched from vvhybe.com, and pressing and holding shows the original.
 */

// 2022's blue: on its edges and its sliders, deeper on paper so they stand out from it at 3:1; a deeper
// one under white words, a lighter one for words on night and the deeper one on paper, so each reads
const HUES =
  "[--lab:#2589ff] light:[--lab:#1662c4] [--lab-fill:#1a6fe0] [--lab-ink:#5aa2ff] light:[--lab-ink:#1662c4] [--magic:#b8860b] light:[--magic:#8a6508]";
// the one touch of other colour in the controls: the channel a slider raises
const DOT: Partial<Record<FilterId, string>> = { red: "bg-[#ff453a]", green: "bg-[#30d158]", blue: "bg-[#0a84ff]" };

/** how long the list of my photographs is waited for */
const LIST_WAIT = 8_000;

const GROUPS: { id: Group[]; title: string; open: boolean }[] = [
  { id: ["tone", "magic"], title: "filters", open: true },
  { id: ["channels"], title: "rgb", open: false },
];

const TOOL =
  "flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold aria-disabled:cursor-default aria-disabled:opacity-40";

/** One filter's slider: its name and value above, the range below; my own two wear 2022's gold dot. */
function Slider({ id, hint, value, neutral, onChange }: (typeof FILTERS)[number] & SliderProps) {
  const input = useId();
  const note = useId();
  const magic = Boolean(hint);
  return (
    <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl bg-fg/5 px-3 py-2">
      {magic && <span aria-hidden className="absolute top-1.5 left-1.5 size-1.5 rounded-full bg-(--magic)" />}
      <label htmlFor={input} className="flex items-center gap-1.5 text-xs font-semibold">
        {DOT[id] && <span aria-hidden className={cx("size-1.5 rounded-full", DOT[id])} />}
        {id}
      </label>
      <span aria-hidden className={cx("text-xs tabular-nums", value === neutral ? "text-dim" : "text-fg")}>
        {value}
      </span>
      <input
        id={input}
        type="range"
        min={0}
        max={100}
        value={value}
        aria-describedby={magic ? note : undefined}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        style={{ "--at": `${value}%` } as CSSProperties}
        className="col-span-2 lab-range w-full"
      />
      {magic && (
        <p id={note} className="col-span-2 text-[0.7rem] text-dim">
          {hint}
        </p>
      )}
    </div>
  );
}
type SliderProps = { value: number; onChange: (value: number) => void };

/** photolab: my photographs, or a picture of the visitor's own, and filters that are plain arithmetic. */
export function Photolab() {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [settings, setSettings] = useState<Settings>(NEUTRAL);
  // held by a pointer or by a key, or turned on by a click with nothing held: any shows the original
  const [held, setHeld] = useState({ pointer: false, key: false, click: false });
  const peek = held.pointer || held.key || held.click;
  const [notice, setNotice] = useState("");
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  // a picture on its way: which of my photographs it is, if it's one of them
  const [pending, setPending] = useState<{ slug?: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = useRef<ImageData | null>(null);
  // the latest picture asked for: one that finishes decoding after a newer one was asked for is dropped
  const asked = useRef(0);
  // the object URL of the visitor's picture on show, let go when another replaces it
  const local = useRef<string | null>(null);
  const fileInput = useId();

  const open = useCallback(async (src: string, meta: Omit<Picture, "src" | "image" | "original">) => {
    const n = ++asked.current;
    // said at once, and the choice marked: a photograph can take a while on a slow link
    setPending({ slug: meta.photo?.slug });
    setNotice(`developing ${meta.title}…`);
    try {
      const next = await load(src, meta);
      if (n !== asked.current) return false;
      setPicture(next);
      setNotice("");
      // a new picture comes in edited, whatever was turned on for the last
      setHeld((h) => ({ ...h, click: false }));
      return true;
    } catch {
      if (n === asked.current)
        setNotice(
          meta.photo
            ? `${meta.title} couldn't be opened here. Open a picture of your own, or drop one.`
            : `${meta.title} couldn't be read as a picture.`,
        );
      return false;
    } finally {
      if (n === asked.current) setPending(null);
    }
  }, []);

  const openPhoto = useCallback(
    (p: Photo) => open(p.src, { title: p.title, name: p.slug, type: typeFromUrl(p.src), photo: p }),
    [open],
  );

  const openFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      if (!TYPES.includes(file.type)) {
        setNotice(`${file.name} isn't a picture photolab can open (png, jpeg, webp, gif, svg, bmp, ico).`);
        return;
      }
      const url = URL.createObjectURL(file);
      void open(url, { title: file.name, name: stem(file.name), type: file.type }).then((opened) => {
        if (!opened) return URL.revokeObjectURL(url);
        if (local.current) URL.revokeObjectURL(local.current);
        local.current = url;
      });
    },
    [open],
  );

  // A picture dropped anywhere on the page opens, as it does in vplayer: left alone, a browser would open a
  // file dropped outside the lab in place of the app. Files only: dropped text or a link isn't a picture.
  useEffect(() => {
    const carriesFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
    // enter and leave come in pairs, one for every element crossed: the page is left when they even out
    let depth = 0;
    const onEnter = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      depth++;
      setOver(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const onOver = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const onDrop = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      openFile(e.dataTransfer?.files[0]);
    };
    const on = { dragenter: onEnter, dragleave: onLeave, dragover: onOver, drop: onDrop };
    for (const [type, fn] of Object.entries(on)) window.addEventListener(type, fn as EventListener);
    return () => {
      for (const [type, fn] of Object.entries(on)) window.removeEventListener(type, fn as EventListener);
    };
  }, [openFile]);

  // my photographs: their list from vvhybe.com, and the first of them on the board
  useEffect(() => {
    const stop = new AbortController();
    // a list that hasn't come in LIST_WAIT isn't coming
    const late = window.setTimeout(() => stop.abort(new DOMException("late", "TimeoutError")), LIST_WAIT);
    // what went wrong is said only if the visitor hasn't moved on to a picture of their own
    const say = (message: string) => {
      if (asked.current === 0) setNotice(`${message} Open a picture of your own, or drop one.`);
    };
    fetch(PHOTOS_URL, { signal: stop.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: unknown) => {
        const list = readList(data);
        setPhotos(list);
        if (!list.length) say("There are no photographs of mine to open just now.");
        else if (asked.current === 0) void openPhoto(list[0]);
      })
      .catch(() => {
        const timedOut = (stop.signal.reason as Error | undefined)?.name === "TimeoutError";
        if (stop.signal.aborted && !timedOut) return; // gone from the page
        setPhotos([]);
        say(timedOut ? "My photographs took too long to come." : "My photographs couldn't be reached from here.");
      })
      .finally(() => window.clearTimeout(late));
    return () => {
      window.clearTimeout(late);
      stop.abort();
    };
  }, [openPhoto]);

  useEffect(
    () => () => {
      if (local.current) URL.revokeObjectURL(local.current);
    },
    [],
  );

  // The picture, redrawn at most once a frame however fast a slider moves; held, the original instead.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!picture || !canvas || !ctx) return;
    const frame = requestAnimationFrame(() => {
      const { original } = picture;
      const { width, height } = original;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (peek) return ctx.putImageData(original, 0, 0);
      if (shown.current?.width !== width || shown.current.height !== height)
        shown.current = new ImageData(width, height);
      applyFilters(original.data, shown.current.data, settings);
      ctx.putImageData(shown.current, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [picture, settings, peek]);

  const save = async () => {
    if (!picture || saving) return;
    setSaving(true);
    // let "saving" show before the whole picture holds up the page
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    try {
      setNotice(`Saved as ${download(await render(picture, settings), picture.name)}.`);
    } catch {
      setNotice("The picture couldn't be saved.");
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    if (isNeutral(settings)) return;
    setSettings(NEUTRAL);
    setNotice("Every filter back where it started.");
  };

  const set = (id: FilterId, value: number) => setSettings((s) => ({ ...s, [id]: value }));

  // press and hold, by pointer or by key, to see the original; let go and the edit comes back
  const hold = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setHeld((h) => ({ ...h, pointer: true }));
    },
    onPointerUp: () => setHeld((h) => ({ ...h, pointer: false })),
    onPointerCancel: () => setHeld((h) => ({ ...h, pointer: false })),
    onLostPointerCapture: () => setHeld((h) => ({ ...h, pointer: false })),
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  };
  const holdKeys = {
    onKeyDown: (e: KeyboardEvent) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        setHeld((h) => ({ ...h, key: true }));
      }
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setHeld((h) => ({ ...h, key: false }));
      }
    },
    // a key let go elsewhere never comes back here
    onBlur: () => setHeld((h) => ({ ...h, key: false })),
    // A click with no press behind it (detail 0) is what a screen reader's browse mode, voice control or a
    // switch sends: with nothing to hold, it turns the original on, and the next turns it off. A key's own
    // click never comes: its keydown and keyup are taken above.
    onClick: (e: MouseEvent) => {
      if (e.detail === 0) setHeld((h) => ({ ...h, click: !h.click }));
    },
  };

  const neutral = isNeutral(settings);

  return (
    <div className={cx("w-full max-w-6xl font-ui", HUES)}>
      {/* 2022's board: a blue edge, its name on it */}
      <div className="relative mt-5 rounded-3xl border-2 border-(--lab) p-3 pt-8 sm:p-4 sm:pt-9">
        <h2 className="absolute -top-[1.15rem] left-1/2 -translate-x-1/2 rounded-full border-2 border-(--lab) bg-bg px-5 py-1 text-lg font-semibold whitespace-nowrap text-(--lab-ink)">
          Photo Lab
        </h2>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_17rem]">
          <section aria-label="the picture" className="grid min-w-0 content-start gap-3">
            <div
              data-drop
              // with a picture, the stage takes its shape, as tall as the screen allows: no empty bands on a phone.
              // Its width is set, so a tall picture's cap on the height never narrows it.
              style={picture ? { aspectRatio: `${picture.original.width} / ${picture.original.height}` } : undefined}
              className={cx(
                "relative flex min-h-0 w-full items-center justify-center overflow-hidden rounded-2xl bg-fg/[0.03] p-3",
                picture
                  ? "max-h-[min(58svh,30rem)] border border-edge md:max-h-[min(68svh,40rem)]"
                  : "h-[min(58svh,30rem)] border-2 border-dashed border-(--lab) md:h-[min(68svh,40rem)]",
                over && "outline-2 -outline-offset-8 outline-(--lab) outline-dashed",
              )}
            >
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={picture ? `${peek ? "the original of" : "editing"} ${picture.title}` : undefined}
                // what's in one of my photographs, from the list, for a screen reader
                aria-description={picture?.photo?.alt}
                {...hold}
                // a finger held still shows the original; one that moves scrolls the page as anywhere else
                // (the scroll cancels the hold), and a long press brings up no menu
                className={cx(
                  "max-h-full max-w-full cursor-pointer touch-manipulation rounded-sm shadow-[0_8px_30px_rgb(0_0_0/0.35)] select-none [-webkit-touch-callout:none]",
                  !picture && "hidden",
                )}
              />
              {picture && peek && (
                <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">
                  original
                </span>
              )}
              {!picture && (
                <div className="grid justify-items-center gap-4 text-center">
                  {photos === null || pending ? (
                    <p className="text-sm text-dim">developing…</p>
                  ) : (
                    <>
                      <CloudUpload aria-hidden className="size-20 text-(--lab)" strokeWidth={1.5} />
                      <p className="text-base text-(--lab-ink)">drag and drop a picture here</p>
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className={cx(TOOL, "bg-(--lab-fill) text-white")}
                      >
                        <ImagePlus aria-hidden className="size-4" />
                        open a picture
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
              <button
                type="button"
                aria-disabled={!picture || undefined}
                aria-pressed={peek}
                {...(picture ? { ...hold, ...holdKeys } : {})}
                className={cx(
                  TOOL,
                  "border border-edge px-3 py-1.5 text-xs select-none aria-pressed:border-(--lab) aria-pressed:text-(--lab-ink)",
                )}
              >
                <Eye aria-hidden className="size-4" />
                hold to see the original
              </button>
              {picture && (
                <p className="min-w-0 text-dim">
                  <span className="text-fg">{picture.title}</span>
                  {picture.photo?.roll && <> · {picture.photo.roll}</>} ·{" "}
                  <span className="tabular-nums">
                    {picture.image.naturalWidth} × {picture.image.naturalHeight}
                  </span>
                </p>
              )}
            </div>

            <p className="text-xs text-dim">
              {picture?.photo ? (
                <>
                  Photographs: my own, all rights reserved.{" "}
                  <a
                    href={picture.photo.page}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-(--lab-ink) underline-offset-2 hover:underline"
                  >
                    see it on vvhybe.com ↗
                  </a>{" "}
                  Save an edit if you like: the photograph stays mine.
                </>
              ) : (
                "Drop a picture here, or open one: it stays on your device."
              )}
            </p>
            {/* always in the page, so a screen reader hears it change */}
            <p role="status" className="min-h-4 text-xs text-fg">
              {notice}
            </p>

            {photos && photos.length > 0 && (
              <Gallery
                photos={photos}
                current={pending ? pending.slug : picture?.photo?.slug}
                onPick={(p) => void openPhoto(p)}
              />
            )}
          </section>

          <aside aria-label="the filters" className="grid content-start gap-3">
            <fieldset disabled={!picture} className="grid gap-3 disabled:opacity-50">
              {GROUPS.map((g) => (
                <Group key={g.title} title={g.title} open={g.open}>
                  {FILTERS.filter((f) => g.id.includes(f.group)).map((f) => (
                    <Slider key={f.id} {...f} value={settings[f.id]} onChange={(v) => set(f.id, v)} />
                  ))}
                </Group>
              ))}
            </fieldset>

            <div className="grid grid-cols-[auto_auto_1fr] items-center gap-2">
              {/* the input is out of sight, just before the label that stands for it and shows its focus */}
              <input
                ref={fileRef}
                id={fileInput}
                type="file"
                accept={TYPES.join(",")}
                aria-label="open a picture"
                className="peer sr-only"
                onChange={(e) => {
                  openFile(e.target.files?.[0]);
                  e.target.value = ""; // so the same file again opens afresh
                }}
              />
              <label
                htmlFor={fileInput}
                title="open a picture"
                className={cx(
                  TOOL,
                  "cursor-pointer border border-edge peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--lab)",
                )}
              >
                <ImagePlus aria-hidden className="size-4" />
                open
              </label>
              <button
                type="button"
                aria-label="reset the filters"
                title="reset the filters"
                aria-disabled={neutral || undefined}
                onClick={reset}
                className={cx(TOOL, "size-10 border border-edge p-0")}
              >
                <RotateCcw aria-hidden className="size-4" />
              </button>
              <button
                type="button"
                aria-disabled={!picture || saving || undefined}
                onClick={save}
                className={cx(TOOL, "bg-(--lab-fill) text-white")}
              >
                <Download aria-hidden className="size-4" />
                {saving ? "saving…" : "save"}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

/** A group of sliders, folding as 2022's did. */
function Group({ title, open, children }: { title: string; open: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-2xl border border-edge p-2.5">
      <summary className="cursor-pointer rounded-lg px-1 py-0.5 text-xs font-semibold text-dim marker:text-(--lab)">
        {title}
      </summary>
      <div className="mt-2.5 grid gap-2">{children}</div>
    </details>
  );
}

/** My photographs, to pick one by. */
function Gallery({ photos, current, onPick }: { photos: Photo[]; current?: string; onPick: (p: Photo) => void }) {
  const heading = useId();
  return (
    <div role="group" aria-labelledby={heading} className="grid gap-2">
      <h3 id={heading} className="text-xs font-semibold text-dim">
        my photographs
      </h3>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5">
        {photos.map((p) => (
          <li key={p.slug}>
            <button
              type="button"
              aria-label={p.title}
              title={p.title}
              aria-pressed={current === p.slug}
              onClick={() => onPick(p)}
              className={cx(
                "group block aspect-square w-full overflow-hidden rounded-lg bg-black",
                current === p.slug ? "ring-2 ring-(--lab)" : "ring-1 ring-edge",
              )}
            >
              <img
                src={p.thumb}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-110"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
