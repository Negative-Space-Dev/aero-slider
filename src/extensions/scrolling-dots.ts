import type { SliderCore } from "../slider.ts";
import { activeElementIn } from "../dom.ts";

// With maxDots set, the dots sit in a sliding track and only a window of them shows, iOS style.
// The window slides, and the dots at its edges shrink, with the slider's own scroll, frame by frame.

export function scrollingDots(core: SliderCore) {
  const { config } = core;
  let dotTrack: HTMLElement | null = null;
  let dotPitch = 0; // distance between neighbouring dots; negative in RTL
  let depths: string[] = []; // each dot's --aero-dot-depth as last written
  /** The first dot the window shows: fractional while the track is between stops. */
  const firstShown = (count: number, at: number) =>
    Math.max(0, Math.min(at - Math.floor(config.maxDots / 2), count - config.maxDots));

  return {
    /** Puts more than maxDots dots in a sliding track; returns what goes in the pagination. */
    wrap(box: HTMLElement, holder: DocumentFragment, dots: HTMLElement[]): Node {
      if (!(config.maxDots > 0 && dots.length > config.maxDots)) return holder;
      dotTrack = document.createElement("div");
      dotTrack.className = "aero-slider__pagination-track";
      dotTrack.append(holder);
      box.classList.add("aero-slider__pagination--scrolling");
      return dotTrack;
    },
    clear(box: HTMLElement): void {
      dotTrack?.remove();
      dotTrack = null;
      depths = [];
      box.classList.remove("aero-slider__pagination--scrolling");
      box.style.removeProperty("--pagination-width");
    },
    measure(box: HTMLElement, dots: HTMLElement[]): void {
      if (!dotTrack) return;
      dotPitch = dots[1]!.offsetLeft - dots[0]!.offsetLeft;
      const width = (config.maxDots - 1) * Math.abs(dotPitch) + dots[0]!.offsetWidth;
      box.style.setProperty("--pagination-width", `${width}px`);
    },
    /** Slides the window to the track's live position `at`, a fractional stop (see stopAt). */
    follow(dots: HTMLElement[], at: number): void {
      if (!dotTrack) return;
      const count = dots.length;
      const first = firstShown(count, at);
      dotTrack.style.setProperty("--track-offset", `${-first * dotPitch}px`);
      // How far inside the window each dot sits: -1 outside it, 0 its outermost dot, 1 the next one
      // in, 2 full size. An edge with no dots beyond it grows back to full size as the window nears it.
      const ease = (beyond: number) => 2 - 2 * Math.min(beyond, 1);
      dots.forEach((dot, i) => {
        const slot = i - first;
        const depth = Math.min(
          slot + ease(first),
          config.maxDots - 1 - slot + ease(count - config.maxDots - first)
        );
        const value = Math.max(-1, Math.min(depth, 2)).toFixed(3);
        if (depths[i] === value) return;
        dot.style.setProperty("--aero-dot-depth", (depths[i] = value));
        // The classes name the nearest whole size.
        const size = Math.round(depth);
        ["hidden", "edge", "near-edge"].forEach((name, k) =>
          dot.classList.toggle(`aero-slider__dot--${name}`, k ? k === size + 1 : size < 0)
        );
      });
    },
    /** Takes the dots outside the window the current stop shows out of the tab order. */
    refresh(dots: HTMLElement[], current: number): void {
      if (!dotTrack) return;
      const first = firstShown(dots.length, current);
      const hidden = dots.filter((dot, i) => {
        const outside = i < first || i >= first + config.maxDots;
        if (!outside) dot.inert = false;
        return outside;
      });
      // A dot leaving the tab order hands focus to the current one, which must be focusable first:
      // End from the first dot lands on one that was outside the window a moment ago.
      if (hidden.includes(activeElementIn(core.container) as HTMLElement)) {
        dots[current]!.focus({ preventScroll: true });
      }
      for (const dot of hidden) dot.inert = true;
    },
  };
}

export type DotWindow = ReturnType<typeof scrollingDots>;
