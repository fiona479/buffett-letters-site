"use strict";

/* One player survives page changes. Audio files are decrypted only after unlock. */
class LibraryAudio {
  constructor(load) {
    this.load = load;
    this.audio = new Audio();
    this.audio.preload = "metadata";
    this.audio.controls = true;
    this.audio.setAttribute("aria-label", "Narration playback");
    this.audio.addEventListener("timeupdate", () => this.save());
    this.audio.addEventListener("pause", () => this.save());
    this.audio.addEventListener("ended", () => {
      this.save();
      if (this.part + 1 < this.track.parts.length) this.openPart(this.part + 1, 0, true);
    });
    this.audio.addEventListener("error", () => this.message("Audio couldn't play. Try opening it again."));
    this.request = 0;
  }

  button(key) {
    return this.tracks?.[key] ? `<button class="btn listen-btn" type="button" data-listen="${key}">▶ Listen with Archie</button>` : "";
  }

  bind(root) {
    root.querySelectorAll("[data-listen]").forEach((button) => {
      button.addEventListener("click", () => this.start(button.dataset.listen));
    });
  }

  start(key) {
    if (!this.tracks?.[key]) return;
    if (this.key === key && this.url && this.ready) {
      this.audio.play().catch(() => this.message("Press Play to continue."));
      return;
    }
    this.save();
    this.ready = false;
    this.key = key;
    this.track = this.tracks[key];
    if (!this.panel) this.createPanel();
    this.panel.hidden = false;
    document.body.classList.add("has-audio");
    this.panel.querySelector(".audio-title").textContent = this.track.title;
    let saved;
    try { saved = JSON.parse(localStorage.getItem("bl-audio-" + key)); } catch (_) { /* start at the beginning */ }
    const part = saved?.version === this.track.version ? Math.max(0, Math.min(this.track.parts.length - 1, saved.part || 0)) : 0;
    this.openPart(part, saved?.version === this.track.version ? saved.time || 0 : 0, true);
  }

  createPanel() {
    this.panel = document.createElement("section");
    this.panel.className = "audio-player";
    this.panel.setAttribute("aria-label", "Listen with Archie");
    this.panel.innerHTML = `<div class="audio-heading"><div><span class="eyebrow">Archie · Narration</span><strong class="audio-title"></strong></div><button class="audio-close" type="button" aria-label="Close audio player">✕</button></div>
      <div class="audio-media"></div>
      <div class="audio-options"><button type="button" data-audio="previous" aria-label="Previous audio part">‹ Part</button><button type="button" data-audio="back">−15 sec</button><button type="button" data-audio="forward">+15 sec</button><button type="button" data-audio="next" aria-label="Next audio part">Part ›</button><label>Speed <select aria-label="Playback speed"><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label></div>
      <p class="audio-status" role="status" aria-live="polite"></p>`;
    this.panel.querySelector(".audio-media").append(this.audio);
    this.panel.querySelector(".audio-close").addEventListener("click", () => this.close());
    this.panel.querySelectorAll("[data-audio]").forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.audio;
      if (action === "previous") this.openPart(Math.max(0, this.part - 1), 0, !this.audio.paused);
      if (action === "next") this.openPart(Math.min(this.track.parts.length - 1, this.part + 1), 0, !this.audio.paused);
      if (action === "back" || action === "forward") {
        if (Number.isFinite(this.audio.duration)) this.audio.currentTime = Math.max(0, Math.min(this.audio.duration, this.audio.currentTime + (action === "back" ? -15 : 15)));
      }
    }));
    const select = this.panel.querySelector("select");
    select.value = localStorage.getItem("bl-audio-speed") || "1";
    if (!select.value) select.value = "1";
    select.addEventListener("change", () => {
      this.audio.defaultPlaybackRate = Number(select.value);
      this.audio.playbackRate = Number(select.value);
      localStorage.setItem("bl-audio-speed", select.value);
    });
    document.body.append(this.panel);
  }

  async openPart(part, time, play) {
    this.save();
    const request = ++this.request;
    this.ready = false;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.part = part;
    this.message(`Opening part ${part + 1} of ${this.track.parts.length}…`);
    this.panel.querySelector('[data-audio="previous"]').disabled = part === 0;
    this.panel.querySelector('[data-audio="next"]').disabled = part === this.track.parts.length - 1;
    try {
      const blob = await this.load(this.track.parts[part].file);
      if (request !== this.request) return;
      this.url = URL.createObjectURL(blob);
      this.audio.src = this.url;
      this.audio.defaultPlaybackRate = Number(this.panel.querySelector("select").value);
      this.audio.playbackRate = Number(this.panel.querySelector("select").value);
      this.audio.onloadedmetadata = () => {
        if (request !== this.request) return;
        this.audio.currentTime = Math.max(0, Math.min(time, Math.max(0, this.audio.duration - 0.1)));
        this.audio.playbackRate = Number(this.panel.querySelector("select").value);
        this.ready = true;
        this.message(`Part ${part + 1} of ${this.track.parts.length} · Your place is saved`);
        if (play) this.audio.play().catch(() => this.message("Press Play to listen."));
      };
      this.audio.load();
    } catch (_) {
      if (request === this.request) this.message("Couldn't open the audio. Check your connection and press Listen to retry.");
    }
  }

  save() {
    if (!this.key || !this.ready) return;
    try {
      localStorage.setItem("bl-audio-" + this.key, JSON.stringify({ version: this.track.version, part: this.part, time: this.audio.currentTime }));
    } catch (_) { /* Playback still works if device storage is unavailable. */ }
  }

  message(text) { if (this.panel) this.panel.querySelector(".audio-status").textContent = text; }

  close() {
    this.save();
    ++this.request;
    this.ready = false;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.key = null;
    if (this.panel) this.panel.hidden = true;
    document.body.classList.remove("has-audio");
  }
}
