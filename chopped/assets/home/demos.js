import { long } from "./clock.js";

const TICKS = 20;

export const fillTicks = (strip, lit) => {
  if (!strip.childElementCount) strip.append(...Array.from({ length: TICKS }, () => document.createElement("i")));
  [...strip.children].forEach((tick, index) => tick.classList.toggle("on", index < lit));
};

const icon = (name, kind) => `<svg class="${kind}" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
const hoursAndMinutes = seconds => `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}`;
const HOUR = 3600;

const TRACKERS = [
  { name: "Deep Work", glyph: "target", color: "#4A8BE5", tint: "#172335", meta: "Weekly · 25h goal", spent: 22.82 * HOUR, goal: 25 * HOUR, elapsed: 3001 },
  { name: "Meetings", glyph: "people", color: "#F7A23A", tint: "#362716", meta: "Weekly · 8h goal", spent: 7.05 * HOUR, goal: 8 * HOUR, elapsed: 0 },
  { name: "Exercise", glyph: "pulse", color: "#1DB3A6", tint: "#0F2A29", meta: "Daily · 45m · 6-day streak", spent: 0.5 * HOUR, goal: 0.75 * HOUR, elapsed: 0 },
  { name: "Email", glyph: "mail", color: "#9D68F0", tint: "#261D37", meta: "Daily · 30m · 12-day streak", spent: 0.45 * HOUR, goal: 0.5 * HOUR, elapsed: 0 },
  { name: "Reading", glyph: "book", color: "#EF6B6B", tint: "#351D1F", meta: "Yearly · 150h goal", spent: 96.17 * HOUR, goal: 150 * HOUR, elapsed: 0 },
];

export class PhoneDemo {
  #running = "Deep Work";

  constructor(list, stopButton) {
    this.stopButton = stopButton;
    this.cards = TRACKERS.map(tracker => ({ ...tracker, element: this.#card(tracker) }));
    list.append(...this.cards.map(card => card.element));
    stopButton.addEventListener("click", () => this.#run(null));
    this.#run(this.#running);
  }

  #card({ name, glyph, color, tint, meta }) {
    const card = document.createElement("div");
    card.className = "card";
    card.style.cssText = `--c:${color};--t:${tint}`;
    card.innerHTML = `<div class="face"><span class="tile">${icon(glyph, "glyph")}</span><span class="words"><b>${name}</b><span class="pixel"></span><span class="meta">${meta}</span></span><span class="total"></span><button class="play-dot" type="button">${icon("play", "solid")}<span class="stop"></span></button></div><div class="ticks"></div>`;
    card.querySelector("button").addEventListener("click", () => this.#run(this.#running === name ? null : name));
    return card;
  }

  #run(name) {
    this.#running = name;
    this.stopButton.disabled = !name;
    for (const card of this.cards) {
      const running = card.name === name;
      if (!running) card.elapsed = 0;
      card.element.classList.toggle("running", running);
      card.element.querySelector("button").setAttribute("aria-label", `${running ? "Stop" : "Start"} ${card.name}`);
      this.#show(card);
    }
  }

  tick(elapsed) {
    const card = this.cards.find(candidate => candidate.name === this.#running);
    if (!card) return;
    card.elapsed += elapsed;
    card.spent += elapsed;
    this.#show(card);
  }

  #show(card) {
    setText(card.element.querySelector(".pixel"), long(card.elapsed));
    setText(card.element.querySelector(".total"), hoursAndMinutes(card.spent));
    fillTicks(card.element.querySelector(".ticks"), Math.min(TICKS, Math.round((card.spent / card.goal) * TICKS)));
  }
}

export const setText = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};

const showFill = range => range.style.setProperty("--fill", `${((range.value - range.min) / (range.max - range.min)) * 100}%`);

const POUR_SECONDS = 1.8;
const WAVE_HEIGHT = 34;

export class GoalDemo {
  static GOAL_MINUTES = 45;
  #level = 0;
  #target = 0;
  #phase = 0;

  constructor(calm) {
    this.calm = calm;
    this.section = document.querySelector("#goals");
    this.range = document.querySelector("#goal-range");
    this.pour = document.querySelector("#pour path");
    this.range.addEventListener("input", () => this.#show());
    addEventListener("resize", () => this.#drawPour());
    this.#show();
    this.#drawPour();
  }

  #show() {
    const minutes = Number(this.range.value);
    const goal = GoalDemo.GOAL_MINUTES;
    const over = minutes - goal;
    const isOver = over > 0;
    showFill(this.range);
    this.range.setAttribute("aria-valuetext", isOver ? `${minutes} minutes, ${over} over your goal` : `${minutes} of ${goal} minutes`);
    this.section.classList.toggle("over", isOver);
    document.querySelector("#goal-total").textContent = hoursAndMinutes(minutes * 60);
    document.querySelector("#goal-detail").textContent = isOver ? `${over}m over your 45m goal` : over === 0 ? "of 0:45 today. Done." : "of 0:45 today";
    const progress = minutes / goal;
    fillTicks(document.querySelector("#goal-ticks"), isOver ? Math.min(TICKS, Math.floor((progress - 1) * TICKS) + 1) : Math.round(progress * TICKS));
    this.#target = isOver ? 1 : 0;
  }

  tick(elapsed) {
    if (this.#level === this.#target) return;
    const step = this.calm ? 1 : elapsed / (this.#target ? POUR_SECONDS : 0.7);
    this.#level = this.#target ? Math.min(1, this.#level + step) : Math.max(0, this.#level - step);
    this.#phase += elapsed * 9;
    this.#drawPour();
  }

  #drawPour() {
    const { clientWidth: width, clientHeight: height } = this.pour.ownerSVGElement.parentElement;
    const drained = this.#level ** 2.2;
    const swell = WAVE_HEIGHT * Math.sin(Math.PI * Math.min(1, drained * 1.15));
    const surface = -WAVE_HEIGHT + (height + 2 * WAVE_HEIGHT) * drained;
    const crest = Array.from({ length: 49 }, (_, step) => {
      const x = (width * step) / 48;
      const wave = 0.7 * Math.sin(x / 120 + this.#phase) + 0.3 * Math.sin(x / 52 - this.#phase * 1.3);
      return `${x.toFixed(1)} ${(surface + swell * wave).toFixed(1)}`;
    });
    this.pour.setAttribute("d", `M${crest.join("L")}L${width} ${height + 1}L0 ${height + 1}Z`);
  }
}

export class BreakDemo {
  static LENGTH = 300;

  constructor(onLevel) {
    this.onLevel = onLevel;
    this.range = document.querySelector("#break-range");
    this.range.addEventListener("input", () => this.show());
    this.show();
  }

  show() {
    const elapsed = Number(this.range.value);
    const left = BreakDemo.LENGTH - elapsed;
    const isOver = left <= 0;
    const time = long(isOver ? elapsed : left);
    const detail = isOver ? `on break, ${long(-left).slice(4)} over` : "left of your break";
    showFill(this.range);
    this.range.setAttribute("aria-valuetext", `${time} ${detail}`);
    document.querySelector("#break-time").textContent = time;
    document.querySelector("#break-detail").textContent = detail;
    fillTicks(document.querySelector("#break-ticks"), Math.min(TICKS, Math.round((elapsed / BreakDemo.LENGTH) * TICKS)));
    this.onLevel(Math.max(0, left / BreakDemo.LENGTH));
  }
}

const minutes = new Intl.NumberFormat("en", { style: "unit", unit: "minute", unitDisplay: "long" });

export class SwitchDemo {
  #clock = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" });
  #drag = null;

  constructor(onTurn, pixelsPerMinute) {
    this.onTurn = onTurn;
    this.pixelsPerMinute = pixelsPerMinute;
    this.range = document.querySelector("#wheel-range");
    this.range.addEventListener("input", () => this.show());
    this.#dragLikeAWheel();
    this.show();
  }

  #dragLikeAWheel() {
    const wheel = this.range.parentElement;
    wheel.addEventListener("pointerdown", event => {
      event.preventDefault();
      wheel.setPointerCapture(event.pointerId);
      this.range.focus({ preventScroll: true, focusVisible: false });
      this.#drag = { x: event.clientX, from: Number(this.range.value), moved: false };
    });
    wheel.addEventListener("pointermove", event => {
      if (!this.#drag) return;
      const travelled = event.clientX - this.#drag.x;
      this.#drag.moved ||= Math.abs(travelled) > 4;
      if (this.#drag.moved) this.#rollTo(this.#drag.from - travelled / this.pixelsPerMinute());
    });
    wheel.addEventListener("pointerup", event => {
      if (this.#drag && !this.#drag.moved) this.#rollTo(this.#drag.from + this.#minutesFromCenter(wheel, event.clientX));
      this.#release();
    });
    wheel.addEventListener("pointercancel", () => this.#release());
  }

  #minutesFromCenter(wheel, x) {
    const { left, width } = wheel.getBoundingClientRect();
    return Math.round((x - left - width / 2) / this.pixelsPerMinute());
  }

  #rollTo(minutes) {
    this.range.value = Math.round(minutes);
    this.show(Math.min(30, Math.max(-30, minutes)));
  }

  #release() {
    this.#drag = null;
    this.show();
  }

  show(rolled = Number(this.range.value)) {
    const offset = Number(this.range.value);
    const time = this.#clock.format(new Date(Date.now() + offset * 60000));
    const relative = offset === 0 ? "Now" : offset > 0 ? `in ${offset} min` : `${-offset} min ago`;
    const result = offset === 0
      ? "Deep Work stops and Meetings starts."
      : offset < 0
        ? `Deep Work now ends at ${time}, and Meetings has already been running for ${minutes.format(-offset)}.`
        : `Deep Work keeps going until ${time}, then Meetings takes over by itself.`;
    this.range.setAttribute("aria-valuetext", `${time}, ${relative}`);
    document.querySelector("#switch-time").textContent = time;
    document.querySelector("#switch-offset").textContent = relative;
    document.querySelector("#switch-result").textContent = result;
    const timeline = document.querySelector(".timeline");
    timeline.style.setProperty("--at", `${50 + rolled * 0.9}%`);
    timeline.classList.toggle("later", offset > 0);
    this.onTurn(rolled);
  }
}

export const thicken = (element, depth, layers) => {
  const edges = Array.from({ length: layers }, (_, index) => {
    const edge = document.createElement("div");
    edge.className = "edge";
    edge.style.transform = `translateZ(${-depth + (depth * index) / (layers - 1)}px)`;
    return edge;
  });
  element.prepend(...edges);
};

const FLOATING_CENTER = { x: 150, y: 300 };

export const liftOutOfPhone = (stack, screen) => {
  for (const layer of stack.querySelectorAll(".layer")) {
    const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = layer;
    layer.style.setProperty("--dx", `${FLOATING_CENTER.x - left - width / 2}px`);
    layer.style.setProperty("--dy", `${FLOATING_CENTER.y - top - height / 2}px`);
    const socket = document.createElement("div");
    const { borderRadius } = getComputedStyle(layer.querySelector(":scope > div") ?? layer);
    const border = screen.clientLeft;
    socket.className = "socket";
    socket.style.cssText = `left:${left - border}px;top:${top - border}px;width:${width}px;height:${height}px;border-radius:${borderRadius}`;
    screen.append(socket);
  }
};
