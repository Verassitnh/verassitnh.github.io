import { VisitClock, long, short } from "./clock.js";
import { BreakDemo, GoalDemo, PhoneDemo, SwitchDemo, fillTicks, setText, liftOutOfPhone, thicken } from "./demos.js";

const find = selector => document.querySelector(selector);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clock = new VisitClock();
const tracked = [...document.querySelectorAll("[data-track]")];
const readStrips = [...document.querySelectorAll("[data-ticks=read]")];
const times = [...document.querySelectorAll("[data-time]")];
const island = find("#island");
const phone = find("#phone");
const props = {};

const phoneDemo = new PhoneDemo(find("#cards"), find("#phone-stop"));
const goalDemo = new GoalDemo(calm);
const breakDemo = new BreakDemo(level => props.cup?.fill(level));
const switchDemo = new SwitchDemo(minutes => props.wheel?.turnTo(minutes), () => props.wheel?.pixelsPerMinute ?? 14);
thicken(phone, 44, 16);
thicken(find("#slab"), 26, 12);
liftOutOfPhone(find("#stack"), find(".slab-screen"));

const wholeVisit = { glyph: "clock", color: "#F2F2F7" };

const showSection = ({ track = null, glyph, color }) => {
  clock.current = track;
  island.style.setProperty("--now", color);
  setText(island.querySelector(".island-name"), track ?? "Total");
  island.querySelector("use").setAttribute("href", `#icon-${glyph}`);
};

const followScroll = () => {
  const middle = innerHeight / 2;
  const section = tracked.find(candidate => {
    const { top, bottom } = candidate.getBoundingClientRect();
    return top <= middle && bottom > middle;
  });
  showSection(section?.dataset ?? wholeVisit);
  if (!clock.everStarted && section && section !== tracked[0]) clock.start();
  find(".bar").classList.toggle("past", scrollY > innerHeight * 0.5);
  for (const strip of readStrips) {
    const { top, height } = strip.parentElement.getBoundingClientRect();
    fillTicks(strip, Math.round(Math.min(1, Math.max(0, (innerHeight * 0.85 - top) / height)) * 20));
  }
};

const readings = {
  total: () => short(clock.total),
  "total-long": () => long(clock.total),
  current: () => short(clock.current ? clock.secondsOn(clock.current) : clock.total),
};

const showTimes = () => {
  for (const element of times) {
    const name = element.dataset.time;
    setText(element, readings[name]?.() ?? short(clock.secondsOn(name)));
  }
};

const visitShares = () => {
  const total = clock.total;
  return tracked
    .map(section => ({ name: section.dataset.track, color: section.dataset.color, seconds: clock.secondsOn(section.dataset.track) }))
    .filter(({ seconds }) => seconds >= 1)
    .map(visit => ({ ...visit, share: visit.seconds / total }));
};

const showBreakdown = () => {
  const shares = visitShares();
  const whole = shares.reduce((sum, { share }) => sum + share, 0);
  props.visit?.show(shares.map(visit => ({ ...visit, share: visit.share / whole })));
  find("#breakdown").replaceChildren(...shares.map(({ name, color, seconds }) => {
    const row = document.createElement("li");
    const time = document.createElement("span");
    row.style.setProperty("--c", color);
    row.textContent = name;
    time.textContent = short(seconds);
    row.append(time);
    return row;
  }));
};

new IntersectionObserver(([entry]) => entry.isIntersecting && showBreakdown(), { threshold: 0.15 }).observe(find("#end"));

clock.onToggle(running => {
  island.hidden = false;
  island.classList.toggle("stopped", !running);
  island.setAttribute("aria-label", running ? "Stop the clock on this page" : "Start the clock on this page");
  find("#ball .sr").textContent = running ? "Stop the clock" : "Start the clock";
  props.hero?.lock(running);
});

const ball = find("#ball");
ball.addEventListener("click", () => clock.toggle());
ball.addEventListener("pointerdown", () => props.hero?.press(true));
for (const ending of ["pointerup", "pointerleave", "pointercancel"]) ball.addEventListener(ending, () => props.hero?.press(false));
island.addEventListener("click", () => clock.toggle());

find("#places").addEventListener("click", event => {
  const place = event.target.closest("button");
  if (!place) return;
  find("#stack").dataset.on = place.dataset.place;
  for (const button of find("#places").children) button.setAttribute("aria-pressed", button === place);
});

addEventListener("pointermove", event => {
  if (calm || event.pointerType === "touch") return;
  const x = (event.clientX / innerWidth) * 2 - 1;
  const y = (event.clientY / innerHeight) * 2 - 1;
  Object.values(props).forEach(prop => prop.leanToward?.(x, y));
  phone.style.setProperty("--ry", `${-20 + x * 9}deg`);
  phone.style.setProperty("--rx", `${10 - y * 5}deg`);
}, { passive: true });

addEventListener("scroll", followScroll, { passive: true });
addEventListener("resize", followScroll, { passive: true });

let stage = null;
let last = performance.now();
const frame = now => {
  const elapsed = Math.min(0.05, (now - last) / 1000);
  phoneDemo.tick(document.hidden ? 0 : (now - last) / 1000);
  last = now;
  clock.tick(now);
  goalDemo.tick(elapsed);
  showTimes();
  stage?.draw(now, elapsed);
  requestAnimationFrame(frame);
};

const buildStage = async () => {
  const [{ Stage }, { HeroRing, VisitRing }, { Cup, MinuteWheel, Heatmap }] = await Promise.all([import("./stage.js"), import("./ring.js"), import("./props.js")]);
  await document.fonts.ready;
  const built = new Stage();
  props.hero = new HeroRing(find("#o"), ball, clock, calm);
  props.cup = new Cup(calm);
  props.wheel = new MinuteWheel(calm);
  props.heat = new Heatmap(calm);
  props.visit = new VisitRing(calm);
  built.add(find("#ring"), props.hero);
  built.add(find("#cup-canvas"), props.cup);
  built.add(find("#wheel-canvas"), props.wheel);
  built.add(find("#heat-canvas"), props.heat);
  built.add(find("#end-canvas"), props.visit);
  document.documentElement.classList.add("gl");
  breakDemo.show();
  switchDemo.show();
  if (clock.running) props.hero.lock(true);
  stage = built;
};

const placeBallWithoutRing = () => {
  const letter = find("#o").getBoundingClientRect();
  const hero = find(".hero").getBoundingClientRect();
  Object.assign(ball.style, { left: `${letter.left - hero.left + letter.width / 2}px`, top: `${letter.top - hero.top + letter.height / 2}px` });
};

placeBallWithoutRing();
followScroll();
requestAnimationFrame(frame);
buildStage().catch(error => {
  console.warn("3D is unavailable, showing the flat page.", error);
  document.documentElement.classList.add("flat");
  placeBallWithoutRing();
});
