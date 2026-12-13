// Attendance reports: generate an Excel report and save it on this computer.
const KINDS = [
  ["daily_presence", "Daily", "mdi:calendar-today"],
  ["monthly_presence", "Monthly", "mdi:calendar-month"],
  ["camera_statistics", "Camera", "mdi:chart-bar"],
];
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const today = () => new Date().toLocaleDateString("en-CA");

class AttendanceReportCard extends HTMLElement {
  setConfig(config) {
    this._config = config;
    if (!this.shadowRoot) this._build();
    this.shadowRoot.querySelector(".title").textContent = config.title || "Reports";
  }

  _build() {
    this.attachShadow({ mode: "open" }).innerHTML = `
      <style>
        ha-card { padding: 12px 16px 16px; }
        .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
        .title { font-size: 16px; font-weight: 500; color: var(--primary-text-color); }
        input { font: inherit; font-size: 14px; color: var(--primary-text-color); background: none;
          border: 1px solid var(--divider-color); border-radius: 8px; padding: 6px 8px; color-scheme: light dark; }
        .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        button { font: inherit; font-size: 14px; color: var(--primary-text-color); cursor: pointer;
          background: var(--secondary-background-color); border: 0; border-radius: 12px; padding: 12px 4px;
          display: flex; flex-direction: column; align-items: center; gap: 6px; }
        button ha-icon { color: var(--primary-color); }
        button:disabled { opacity: .5; cursor: default; }
        button:focus-visible, input:focus-visible { outline: 2px solid var(--primary-color); }
        .msg { font-size: 13px; color: var(--secondary-text-color); margin-top: 10px; }
        .msg:empty { display: none; }
        .msg.error { color: var(--error-color); }
      </style>
      <ha-card>
        <div class="top"><span class="title"></span><input type="date" aria-label="Report date"></div>
        <div class="row">${KINDS.map(([kind, label, icon]) =>
          `<button data-kind="${kind}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`).join("")}</div>
        <div class="msg" role="status"></div>
      </ha-card>`;
    this._date = this.shadowRoot.querySelector("input");
    this._msg = this.shadowRoot.querySelector(".msg");
    this._buttons = [...this.shadowRoot.querySelectorAll("button")];
    this._date.addEventListener("change", () => { this._picked = !!this._date.value; });
    this._buttons.forEach((b) => b.addEventListener("click", () => this._run(b.dataset.kind)));
  }

  set hass(hass) {
    this._hass = hass;
    // A wall screen stays open for days: follow today until someone picks a date.
    if (!this._picked && this._date.value !== today()) this._date.value = today();
    this._date.max = today();
  }

  _say(text, error = false) {
    this._msg.textContent = text;
    this._msg.classList.toggle("error", error);
  }

  async _run(kind) {
    const data = { kind, include_file: true };
    if (this._picked) data.date = this._date.value;
    this._buttons.forEach((b) => { b.disabled = true; });
    this._say("Creating report…");
    try {
      const { response } = await this._hass.callService(
        "techmark_attendance", "generate_report", data, undefined, false, true);
      const bytes = Uint8Array.from(atob(response.content), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: XLSX }));
      const link = Object.assign(document.createElement("a"), { href: url, download: response.filename });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      this._say(`Downloaded ${response.filename}`);
    } catch (err) {
      this._say(err?.message || "The report could not be created.", true);
    } finally {
      this._buttons.forEach((b) => { b.disabled = false; });
    }
  }

  getCardSize() { return 3; }
  getGridOptions() { return { columns: 12, rows: "auto" }; }
  static getStubConfig() { return {}; }
}
if (!customElements.get("attendance-report-card")) {
  customElements.define("attendance-report-card", AttendanceReportCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "attendance-report-card",
    name: "Attendance reports",
    description: "Create and download Techmark Attendance reports",
  });
}
