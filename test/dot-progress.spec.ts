import {
  type Page,
  create,
  expect,
  failOnPageErrors,
  mount,
  settled,
  slider,
  test,
} from "./fixtures";

failOnPageErrors();

/** Each dot's --aero-dot-progress, in order. */
const progress = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("#s .aero-slider__dot")].map((dot) =>
      Number(dot.style.getPropertyValue("--aero-dot-progress"))
    )
  );

const scrollTrack = (page: Page, left: number) =>
  page.evaluate((left) => {
    document.querySelector("#s .aero-slider__track")!.scrollTo({ left, behavior: "instant" });
  }, left);

test("a resting slider gives its current dot 1 and every other dot 0", async ({ page }) => {
  await mount(page, slider("s", 5));
  await create(page, "s");
  expect(await progress(page)).toEqual([1, 0, 0, 0, 0]);
  await page.evaluate(() => window.sliders.s!.goTo(3, { instant: true }));
  await expect.poll(() => progress(page)).toEqual([0, 0, 0, 1, 0]);
});

test("between two stops, the two dots share the progress by distance", async ({ page }) => {
  await mount(page, slider("s", 5));
  await create(page, "s", { snap: "none" });
  await scrollTrack(page, 750); // a quarter of the way from slide 1 to slide 2
  await expect.poll(() => progress(page)).toEqual([0, 0.75, 0.25, 0, 0]);
});

test("the dots follow a smooth goTo() frame by frame", async ({ page }) => {
  await mount(page, slider("s", 5));
  await create(page, "s");
  const frames = await page.evaluate(async () => {
    const [first, second] = document.querySelectorAll<HTMLElement>("#s .aero-slider__dot");
    const seen: [number, number][] = [];
    window.sliders.s!.goTo(1);
    const start = performance.now();
    while (performance.now() - start < 1500) {
      await new Promise(requestAnimationFrame);
      seen.push(
        [first, second].map((d) => Number(d!.style.getPropertyValue("--aero-dot-progress"))) as [
          number,
          number,
        ]
      );
    }
    return seen;
  });
  const between = frames.filter(([a, b]) => a > 0 && a < 1);
  expect(between.length).toBeGreaterThan(3);
  for (const [a, b] of between) expect(a + b).toBeCloseTo(1, 2);
  expect(between.map(([a]) => a)).toEqual(between.map(([a]) => a).sort((x, y) => y - x));
  expect(frames.at(-1)).toEqual([0, 1]);
});

test("on a loop, the way from the last slide to the first shares their dots", async ({ page }) => {
  await mount(page, slider("s", 5));
  await create(page, "s", { loop: true, snap: "none" });
  await page.evaluate(() => window.sliders.s!.goTo(4, { instant: true }));
  await settled(page, "s");
  await page.evaluate(() => {
    document.querySelector("#s .aero-slider__track")!.scrollBy({ left: 300, behavior: "instant" });
  });
  await expect.poll(() => progress(page)).toEqual([0.5, 0, 0, 0, 0.5]);
});

test("with maxDots, the window slides and its edges size with the track", async ({ page }) => {
  await mount(page, slider("s", 12));
  await create(page, "s", { maxDots: 5, snap: "none" });
  await scrollTrack(page, 2700); // halfway from slide 4 to slide 5
  const window = () =>
    page.evaluate(() => {
      const dots = [...document.querySelectorAll<HTMLElement>("#s .aero-slider__dot")];
      const track = document.querySelector<HTMLElement>("#s .aero-slider__pagination-track")!;
      const pitch = dots[1]!.offsetLeft - dots[0]!.offsetLeft;
      return {
        slid: -parseFloat(track.style.getPropertyValue("--track-offset")) / pitch,
        depths: dots.map((dot) => Number(dot.style.getPropertyValue("--aero-dot-depth"))),
      };
    });
  // The window starts 2.5 dots in, so dots 2 and 7 are each half outside it.
  await expect.poll(window).toEqual({
    slid: 2.5,
    depths: [-1, -1, -0.5, 0.5, 1.5, 1.5, 0.5, -0.5, -1, -1, -1, -1],
  });
});
