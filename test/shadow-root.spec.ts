import {
  type Page,
  expect,
  expectNear,
  failOnPageErrors,
  mount,
  nextFrame,
  test,
} from "./fixtures";

failOnPageErrors();

/**
 * One slider with `n` slides inside an open shadow root on `#host`, with the library's stylesheet
 * linked inside the root, since a document's stylesheets never reach it. `window.sliders.s` holds
 * the instance.
 */
async function mountInShadowRoot(page: Page, n: number, config: object = {}): Promise<void> {
  await mount(page, `<div id="host"></div>`);
  await page.evaluate(
    async ([n, config]) => {
      const root = document.getElementById("host")!.attachShadow({ mode: "open" });
      const link = Object.assign(document.createElement("link"), {
        rel: "stylesheet",
        href: "/dist/aero-slider.min.css",
      });
      const slides = Array.from({ length: n }, (_, i) => `<div><div>${i}</div></div>`).join("");
      root.innerHTML = `<div id="s" class="aero-slider" style="width:600px;--aero-slide-gap:10px"><div class="aero-slider__viewport" style="position:relative"><button class="aero-slider__nav--prev" aria-label="Previous"></button><button class="aero-slider__nav--next" aria-label="Next"></button><div class="aero-slider__track">${slides}</div></div></div>`;
      const loaded = new Promise((resolve) => link.addEventListener("load", resolve));
      root.prepend(link);
      await loaded;
      window.sliders.s = window.createSlider(root.getElementById("s")!, config);
    },
    [n, config] as const
  );
}

const trackPosition = (page: Page) =>
  page.evaluate(() => {
    const track = document
      .getElementById("host")!
      .shadowRoot!.querySelector(".aero-slider__track")!;
    return Math.round(track.scrollLeft);
  });

/** Resolves once the track has held one scroll position for `ms` and at least five frames. */
const stillFor = (page: Page, ms: number) =>
  page.evaluate(async (ms) => {
    const track = document
      .getElementById("host")!
      .shadowRoot!.querySelector(".aero-slider__track")!;
    let last = track.scrollLeft;
    let since = performance.now();
    let frames = 0;
    while (frames < 5 || performance.now() - since < ms) {
      await new Promise(requestAnimationFrame);
      if (track.scrollLeft !== last) {
        last = track.scrollLeft;
        since = performance.now();
        frames = 0;
      } else frames++;
    }
  }, ms);

const focusedLabel = (page: Page) =>
  page.evaluate(
    () =>
      document.getElementById("host")!.shadowRoot!.activeElement?.getAttribute("aria-label") ?? null
  );

test("in a shadow root, Enter on a nav button that disables hands focus to the other", async ({
  page,
}) => {
  await mountInShadowRoot(page, 3);
  const next = page.getByRole("button", { name: "Next" });
  await next.focus();
  expect(await focusedLabel(page)).toBe("Next");

  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(next).toBeDisabled();
  await expect.poll(() => focusedLabel(page)).toBe("Previous");
});

test.describe("touch", () => {
  test.use({ hasTouch: true });
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "Holding a finger down needs CDP touch events, which only Chromium has"
  );

  // A window listener sees a touch inside a shadow root as coming from the host, so the slider
  // must read where the touch started to count the finger. The browser takes a panning finger over
  // and sends pointercancel, so only the touch events say that the finger is still down.
  test("in a shadow root, settle waits for a finger that panned the track and stays down", async ({
    page,
  }) => {
    await mountInShadowRoot(page, 4, { loop: true, snap: "settle", scrollDuration: 300 });
    await page.evaluate(() => window.sliders.s!.goTo(1, { instant: true }));
    await stillFor(page, 150);
    const start = await trackPosition(page);
    const cdp = await page.context().newCDPSession(page);
    const box = (await page.locator("#s .aero-slider__track").boundingBox())!;
    await page.mouse.move(box.x + 300, box.y + 60);
    await page.mouse.wheel(120, 0);
    await expect.poll(() => trackPosition(page)).toBeGreaterThan(start + 20);

    const x = box.x + 400;
    const y = box.y + 60;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x - i * 10, y }],
      });
      await nextFrame(page);
    }
    await stillFor(page, 150);
    const at = await trackPosition(page);
    await page.waitForTimeout(700);
    expectNear(await trackPosition(page), at);

    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  });
});
