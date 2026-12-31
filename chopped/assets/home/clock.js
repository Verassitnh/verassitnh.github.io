const pad = value => String(value).padStart(2, "0");

export const short = seconds => {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  return hours ? `${hours}:${pad(minutes)}:${pad(whole % 60)}` : `${minutes}:${pad(whole % 60)}`;
};

export const long = seconds => {
  const whole = Math.floor(seconds);
  return [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60].map(pad).join(":");
};

export class VisitClock {
  running = false;
  everStarted = false;
  current = null;
  spent = new Map();
  #last = 0;
  #listeners = [];

  onToggle(listener) {
    this.#listeners.push(listener);
  }

  start() {
    this.everStarted = true;
    this.#setRunning(true);
  }

  stop() {
    this.#setRunning(false);
  }

  toggle() {
    if (this.running) this.stop();
    else this.start();
  }

  tick(now) {
    const passed = Math.min(1, (now - this.#last) / 1000);
    this.#last = now;
    if (!this.running || !this.current || document.hidden) return;
    this.spent.set(this.current, this.secondsOn(this.current) + passed);
  }

  secondsOn(name) {
    return this.spent.get(name) ?? 0;
  }

  get total() {
    return [...this.spent.values()].reduce((sum, seconds) => sum + seconds, 0);
  }

  #setRunning(running) {
    if (this.running === running) return;
    this.running = running;
    this.#listeners.forEach(listener => listener(running));
  }
}
