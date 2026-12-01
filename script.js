
"use strict";

/* =====================================
   WEBMAKER OS
   Version: 2026-12-01.1
===================================== */

const BUILD_VERSION = "2026-12-01.1";
const STORAGE = "webmaker-os-v1";

const $ = id => document.getElementById(id);

let zIndex = 200;
let windowCount = 0;
let activeDesktop = 0;
let desktops = ["Desktop 1"];
let openWindows = new Map();
let fileObjects = [];
let recycleItems = [];
let notifications = [];
let customApps = [];
let editorDirty = false;
let pendingUpdate = null;
let booted = false;
let calculatorExpression = "";
let activeMediaURL = null;
let wallpaperURL = null;

let settings = {
  accent: "#a970ff",
  theme: "dark",
  wallpaper: "",
  sound: true,
  weatherCity: "Tokyo",
  version: BUILD_VERSION
};

/* =====================================
   STORAGE
===================================== */

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE) || "{}");

    settings = {...settings, ...saved.settings};
    recycleItems = saved.recycleItems || [];
    customApps = saved.customApps || [];
    desktops = saved.desktops || ["Desktop 1"];
  } catch (error) {
    console.warn("Saved settings could not be loaded.", error);
  }

  applySettings();
}

function saveData() {
  try {
    localStorage.setItem(STORAGE, JSON.stringify({
      settings,
      recycleItems,
      customApps,
      desktops
    }));
  } catch (error) {
    notify("Storage full", "Some settings could not be saved.");
  }
}

function applySettings() {
  document.documentElement.style.setProperty(
    "--accent", settings.accent
  );

  document.documentElement.dataset.theme = settings.theme;

  if (settings.theme === "light") {
    document.documentElement.style.setProperty("--bg", "#e9edf6");
    document.documentElement.style.setProperty("--panel", "#ffffff");
    document.documentElement.style.setProperty("--text", "#172033");
  } else {
    document.documentElement.style.setProperty("--bg", "#090d19");
    document.documentElement.style.setProperty("--panel", "#111827");
    document.documentElement.style.setProperty("--text", "#f4f3ff");
  }

  if (settings.wallpaper) {
    $("desktop").style.backgroundImage =
      `linear-gradient(rgba(4,8,20,.35),rgba(4,8,20,.35)),url("${settings.wallpaper}")`;
  }
}

/* =====================================
   NOTIFICATIONS
===================================== */

function notify(title, message) {
  const item = {title, message, time: new Date().toLocaleTimeString()};

  notifications.unshift(item);
  notifications = notifications.slice(0, 30);

  const toast = document.createElement("div");
  toast.className = "toast";

  const heading = document.createElement("strong");
  heading.textContent = title;

  const body = document.createElement("div");
  body.textContent = message;

  toast.append(heading, body);
  $("notificationArea").appendChild(toast);

  setTimeout(() => toast.remove(), 4500);

  renderNotifications();
}

function renderNotifications() {
  $("notificationList").replaceChildren();

  if (!notifications.length) {
    $("notificationList").textContent = "No new notifications.";
    return;
  }

  notifications.forEach(item => {
    const el = document.createElement("div");
    el.className = "game-card";

    const title = document.createElement("strong");
    title.textContent = item.title;

    const message = document.createElement("p");
    message.textContent = item.message;

    const time = document.createElement("small");
    time.textContent = item.time;

    el.append(title, message, time);
    $("notificationList").appendChild(el);
  });
}

/* =====================================
   CLOCK
===================================== */

function updateClock() {
  const now = new Date();

  const time = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });

  const date = now.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric"
  });

  ["clock","taskTime","lockClock"].forEach(id => {
    if ($(id)) $(id).textContent = time;
  });

  ["date","taskDate","desktopDate","lockDate"].forEach(id => {
    if ($(id)) $(id).textContent = date;
  });
}

updateClock();
setInterval(updateClock, 1000);

/* =====================================
   STARTUP
===================================== */

function startBoot() {
  if (booted) return;

  booted = true;

  const button = $("bootButton");
  button.disabled = true;
  button.textContent = "STARTING...";

  const progress = $("bootProgress");
  const status = $("bootStatus");

  let value = 0;

  const messages = [
    "Initializing system...",
    "Loading desktop...",
    "Preparing applications...",
    "Connecting to WebMaker...",
    "Starting Tokyo Edition..."
  ];

  const interval = setInterval(() => {
    value += Math.random() * 13 + 5;
    value = Math.min(value, 100);

    progress.style.width = value + "%";

    const index = Math.min(
      Math.floor(value / 21),
      messages.length - 1
    );

    status.textContent = messages[index];

    if (value >= 100) {
      clearInterval(interval);

      setTimeout(() => {
        $("bootScreen").style.display = "none";
        $("desktop").style.display = "block";

        notify("Welcome", "WebMaker OS is ready.");

        refreshDesktop();
        checkWeather();
      }, 350);
    }
  }, 180);
}

$("bootButton").addEventListener("click", startBoot);

/* =====================================
   OPTIONAL BOOT SOUND
===================================== */

function playBootSound() {
  if (!settings.sound) return;

  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = 440;

    gain.gain.setValueAtTime(.04, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      .001, context.currentTime + .6
    );

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start();
    oscillator.stop(context.currentTime + .6);
    oscillator.onended = () => context.close();

  } catch (error) {
    console.warn("Audio unavailable.", error);
  }
}

$("bootButton").addEventListener("click", playBootSound);

/* =====================================
   WINDOW SYSTEM
===================================== */

function openApp(app) {
  $("startMenu").classList.add("hidden");

  const existing = [...openWindows.values()].find(
    w => w.app === app && !w.closed
  );

  if (existing) {
    if (existing.desktop !== activeDesktop) {
      switchDesktop(existing.desktop);
    }

    existing.minimized = false;
    existing.element.classList.remove("hidden");
    focusWindow(existing.id);
    return;
  }

  const definitions = {
    explorer: ["File Explorer", 560, 410, explorerApp],
    notepad: ["WebMaker Notepad", 560, 420, notepadApp],
    calculator: ["Calculator", 340, 410, calculatorApp],
    images: ["Image Viewer", 570, 420, imageApp],
    media: ["Media Player", 570, 440, mediaApp],
    pdf: ["PDF Reader", 650, 500, pdfApp],
    settings: ["Personalization", 550, 460, settingsApp],
    browser: ["Web Browser", 560, 390, browserApp],
    games: ["Game Center", 560, 440, gamesApp],
    store: ["WebMaker App Store", 560, 430, storeApp],
    recycle: ["Recycle Bin", 480, 370, recycleApp],
    terminal: ["WebMaker Terminal", 520, 350, terminalApp]
  };

  if (!definitions[app]) return;

  const [title, width, height, renderer] = definitions[app];

  const id = "window-" + (++windowCount);

  const win = document.createElement("section");
  win.className = "app-window";
  win.dataset.id = id;
  win.dataset.desktop = activeDesktop;

  win.style.width = width + "px";
  win.style.height = height + "px";
  win.style.left = Math.max(10, (innerWidth - width) / 2) + "px";
  win.style.top = Math.max(20, (innerHeight - height) / 2) + "px";

  const bar = document.createElement("div");
  bar.className = "window-titlebar";

  const titleElement = document.createElement("span");
  titleElement.className = "window-title";
  titleElement.textContent = title;

  const controls = document.createElement("div");
  controls.className = "window-controls";

  const min = createButton("−", () => minimizeWindow(id));
  const max = createButton("□", () => maximizeWindow(id));
  const close = createButton("×", () => closeWindow(id));
  close.classList.add("close");

  controls.append(min, max, close);
  bar.append(titleElement, controls);

  const content = document.createElement("div");
  content.className = "window-content";

  const resize = document.createElement("div");
  resize.className = "resize-handle";

  win.append(bar, content, resize);

  $("windowLayer").appendChild(win);

  const object = {
    id, app, element: win, content,
    desktop: activeDesktop,
    minimized: false,
    maximized: false,
    closed: false,
    previous: null
  };

  openWindows.set(id, object);

  renderer(content);

  makeDraggable(object, bar);
  makeResizable(object, resize);
  focusWindow(id);
  refreshTaskbar();
  refreshDesktop();
}

function createButton(text, action) {
  const button = document.createElement("button");
  button.textContent = text;
  button.addEventListener("click", action);
  return button;
}

function focusWindow(id) {
  const win = openWindows.get(id);
  if (!win) return;

  zIndex++;
  win.element.style.zIndex = zIndex;

  openWindows.forEach(other => {
    other.element.classList.remove("focused");
  });

  win.element.classList.add("focused");
  refreshTaskbar();
}

function minimizeWindow(id) {
  const win = openWindows.get(id);
  if (!win) return;

  win.minimized = true;
  win.element.classList.add("hidden");
  refreshTaskbar();
}

function maximizeWindow(id) {
  const win = openWindows.get(id);
  if (!win) return;

  if (!win.maximized) {
    win.previous = {
      left: win.element.style.left,
      top: win.element.style.top,
      width: win.element.style.width,
      height: win.element.style.height
    };

    win.element.classList.add("maximized");
    win.maximized = true;
  } else {
    win.element.classList.remove("maximized");
    Object.assign(win.element.style, win.previous);
    win.maximized = false;
  }
}

function closeWindow(id) {
  const win = openWindows.get(id);
  if (!win) return;

  if (win.app === "notepad" && editorDirty) {
    if (!confirm("Close the editor? Your draft has been saved locally.")) {
      return;
    }
  }

  win.closed = true;
  win.element.remove();
  openWindows.delete(id);

  refreshTaskbar();
  refreshDesktop();
}

function makeDraggable(win, bar) {
  let startX, startY, originalX, originalY, moving = false;

  bar.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    if (win.maximized) return;

    moving = true;
    startX = event.clientX;
    startY = event.clientY;
    originalX = win.element.offsetLeft;
    originalY = win.element.offsetTop;

    focusWindow(win.id);

    bar.setPointerCapture(event.pointerId);
  });

  bar.addEventListener("pointermove", event => {
    if (!moving) return;

    const x = originalX + event.clientX - startX;
    const y = originalY + event.clientY - startY;

    win.element.style.left =
      Math.max(0, Math.min(x, innerWidth - 80)) + "px";

    win.element.style.top =
      Math.max(0, Math.min(y, innerHeight - 100)) + "px";
  });

  bar.addEventListener("pointerup", () => moving = false);
  bar.addEventListener("pointercancel", () => moving = false);

  win.element.addEventListener("pointerdown", () => focusWindow(win.id));
}

function makeResizable(win, handle) {
  let startX, startY, startW, startH, resizing = false;

  handle.addEventListener("pointerdown", event => {
    if (win.maximized) return;

    event.preventDefault();
    resizing = true;

    startX = event.clientX;
    startY = event.clientY;
    startW = win.element.offsetWidth;
    startH = win.element.offsetHeight;

    handle.setPointerCapture(event.pointerId);
    focusWindow(win.id);
  });

  handle.addEventListener("pointermove", event => {
    if (!resizing) return;

    win.element.style.width =
      Math.max(260, Math.min(innerWidth - win.element.offsetLeft,
        startW + event.clientX - startX)) + "px";

    win.element.style.height =
      Math.max(170, Math.min(innerHeight - 80,
        startH + event.clientY - startY)) + "px";
  });

  handle.addEventListener("pointerup", () => resizing = false);
  handle.addEventListener("pointercancel", () => resizing = false);
}

/* =====================================
   TASKBAR
===================================== */

function refreshTaskbar() {
  $("taskApps").replaceChildren();

  openWindows.forEach(win => {
    if (win.desktop !== activeDesktop) return;

    const button = document.createElement("button");
    button.className = "task-app running";
    button.textContent = win.element.querySelector(".window-title").textContent;

    button.addEventListener("click", () => {
      if (win.minimized) {
        win.minimized = false;
        win.element.classList.remove("hidden");
        focusWindow(win.id);
      } else {
        minimizeWindow(win.id);
      }
    });

    $("taskApps").appendChild(button);
  });
}

function refreshDesktop() {
  openWindows.forEach(win => {
    const visible = win.desktop === activeDesktop &&
      !win.minimized && !win.closed;

    win.element.classList.toggle("hidden", !visible);
  });

  refreshTaskbar();
}

/* =====================================
   VIRTUAL DESKTOPS
===================================== */

function renderDesktops() {
  $("desktopList").replaceChildren();

  desktops.forEach((name, index) => {
    const button = createButton(
      (index === activeDesktop ? "● " : "○ ") + name,
      () => {
        switchDesktop(index);
        $("desktopMenu").classList.add("hidden");
      }
    );

    $("desktopList").appendChild(button);
  });
}

function switchDesktop(index) {
  if (index < 0 || index >= desktops.length) return;

  activeDesktop = index;
  refreshDesktop();
  renderDesktops();
}

$("addDesktop").addEventListener("click", () => {
  if (desktops.length >= 5) {
    notify("Desktop limit", "You can create up to five desktops.");
    return;
  }

  desktops.push("Desktop " + (desktops.length + 1));
  saveData();
  switchDesktop(desktops.length - 1);
});

$("desktopSwitcher").addEventListener("click", () => {
  $("desktopMenu").classList.toggle("hidden");
  renderDesktops();
});

/* =====================================
   START MENU AND APP LAUNCHING
===================================== */

$("startButton").addEventListener("click", () => {
  $("startMenu").classList.toggle("hidden");
  $("notificationCenter").classList.add("hidden");
});

document.querySelectorAll("[data-app]").forEach(button => {
  button.addEventListener("click", () => {
    openApp(button.dataset.app);
  });
});

$("appSearch").addEventListener("input", event => {
  const query = event.target.value.toLowerCase();

  document.querySelectorAll(".start-apps button").forEach(button => {
    button.style.display =
      button.textContent.toLowerCase().includes(query) ? "" : "none";
  });
});

/* =====================================
   FILE EXPLORER
===================================== */

function explorerApp(root) {
  root.innerHTML = `
    <h2>File Explorer</h2>
    <p>Browse files selected with your permission.</p>
    <button class="app-button" id="pickFiles">Choose files</button>
    <button class="app-button secondary" id="pickFolder">Choose folder</button>
    <div id="fileList" class="file-list">
      No files selected.
    </div>
    <div id="dropZone" class="game-card">
      Drop files here to open them.
    </div>
  `;

  root.querySelector("#pickFiles").onclick = () =>
    $("fileInput").click();

  root.querySelector("#pickFolder").onclick = () =>
    $("folderInput").click();

  const drop = root.querySelector("#dropZone");

  drop.addEventListener("dragover", e => {
    e.preventDefault();
    drop.style.border = "1px solid var(--accent)";
  });

  drop.addEventListener("dragleave", () => {
    drop.style.border = "";
  });

  drop.addEventListener("drop", e => {
    e.preventDefault();
    addFiles(e.dataTransfer.files);
  });

  renderFiles(root);
}

function addFiles(files) {
  for (const file of files) {
    if (fileObjects.length >= 100) {
      notify("File limit", "Please select fewer files.");
      break;
    }

    fileObjects.push(file);
  }

  openWindows.forEach(win => {
    if (win.app === "explorer") renderFiles(win.content);
  });

  notify("Files added", files.length + " file(s) selected.");
}

function renderFiles(root) {
  const list = root.querySelector("#fileList");
  if (!list) return;

  list.replaceChildren();

  if (!fileObjects.length) {
    list.textContent = "No files selected.";
    return;
  }

  fileObjects.forEach((file, index) => {
    const item = document.createElement("div");
    item.className = "file-item";

    const name = document.createElement("span");
    name.textContent = file.name + " (" +
      Math.round(file.size / 1024) + " KB)";

    const open = createButton("Open", () => openLocalFile(file));
    const remove = createButton("×", () => {
      fileObjects.splice(index, 1);
      renderFiles(root);
    });

    item.append(name, open, remove);
    list.appendChild(item);
  });
}

$("fileInput").addEventListener("change", event => {
  addFiles(event.target.files);
  event.target.value = "";
});

$("folderInput").addEventListener("change", event => {
  addFiles(event.target.files);
  event.target.value = "";
});

function openLocalFile(file) {
  const name = file.name.toLowerCase();

  if (file.type.startsWith("image/")) {
    showFileInApp("images", file);
  } else if (file.type.startsWith("audio/") ||
             file.type.startsWith("video/")) {
    showFileInApp("media", file);
  } else if (file.type === "application/pdf" ||
             name.endsWith(".pdf")) {
    showFileInApp("pdf", file);
  } else if (file.type.startsWith("text/") ||
             /\.(txt|md|html|css|js|json|csv)$/i.test(name)) {
    file.text().then(text => {
      openApp("notepad");
      const editor = document.querySelector(
        "#windowLayer .app-window:not(.hidden) textarea.editor"
      );

      if (editor) editor.value = text;
    });
  } else {
    notify("Unsupported preview", "This file type cannot be previewed.");
  }
}

function showFileInApp(app, file) {
  const url = URL.createObjectURL(file);
  openApp(app);

  const windows = [...openWindows.values()].filter(w => w.app === app);
  const win = windows[windows.length - 1];

  if (win) {
    win.content.dataset.fileUrl = url;
    win.content.dataset.fileName = file.name;
    renderFilePreview(win.content, app, url, file.name);
  }
}

/* =====================================
   NOTEPAD
===================================== */

function notepadApp(root) {
  const draft = localStorage.getItem("webmaker-draft") || "";

  root.innerHTML = `
    <h2>WebMaker Notepad</h2>
    <div class="app-section">
      <button class="app-button" id="saveText">Download file</button>
      <button class="app-button secondary" id="clearText">New document</button>
      <span id="saveStatus">Draft saved locally</span>
    </div>
    <textarea class="editor" id="textEditor"
      placeholder="Start writing..."></textarea>
  `;

  const editor = root.querySelector("#textEditor");
  editor.value = draft;

  editor.addEventListener("input", () => {
    editorDirty = true;
    localStorage.setItem("webmaker-draft", editor.value);
    root.querySelector("#saveStatus").textContent = "Draft saved locally";
  });

  root.querySelector("#saveText").onclick = () => {
    const blob = new Blob([editor.value], {
      type: "text/plain;charset=utf-8"
    });

    downloadBlob(blob, "WebMaker-Document.txt");
    editorDirty = false;
    notify("Document saved", "Your text file was downloaded.");
  };

  root.querySelector("#clearText").onclick = () => {
    if (!confirm("Create a new document?")) return;

    editor.value = "";
    localStorage.removeItem("webmaker-draft");
    editorDirty = false;
  };
}

/* =====================================
   DOWNLOAD HELPER
===================================== */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/* =====================================
   CALCULATOR
===================================== */

function calculatorApp(root) {
  root.innerHTML = `
    <h2>Calculator</h2>
    <div id="calcResult" class="result">0</div>
    <div class="calc-grid">
      ${["7","8","9","÷","4","5","6","×","1","2","3","-","0",".","=","+","C","(",")","⌫"].map(x =>
        `<button data-key="${x}">${x}</button>`
      ).join("")}
    </div>
  `;

  root.querySelectorAll("[data-key]").forEach(button => {
    button.addEventListener("click", () => {
      calculatorKey(button.dataset.key, root);
    });
  });
}

function calculatorKey(key, root) {
  const display = root.querySelector("#calcResult");

  if (key === "C") {
    calculatorExpression = "";
  } else if (key === "⌫") {
    calculatorExpression = calculatorExpression.slice(0,-1);
  } else if (key === "=") {
    try {
      const expression = calculatorExpression
        .replace(/×/g,"*")
        .replace(/÷/g,"/");

      if (!/^[0-9+\-*/().\s]+$/.test(expression)) {
        throw new Error("Invalid expression");
      }

      const result = Function('"use strict"; return (' +
        expression + ')')();

      if (!Number.isFinite(result)) throw new Error("Invalid result");

      calculatorExpression = String(result);
    } catch {
      display.textContent = "Error";
      calculatorExpression = "";
      return;
    }
  } else {
    calculatorExpression += key;
  }

  display.textContent = calculatorExpression || "0";
}

/* =====================================
   IMAGE VIEWER
===================================== */

function imageApp(root) {
  root.innerHTML = `
    <h2>Image Studio</h2>
    <input type="file" id="imagePicker" accept="image/*">
    <div class="app-section">
      <button class="app-button" id="zoomIn">Zoom +</button>
      <button class="app-button" id="zoomOut">Zoom -</button>
      <button class="app-button secondary" id="rotate">Rotate</button>
      <button class="app-button secondary" id="resetImage">Reset</button>
    </div>
    <div id="imageStage" style="overflow:auto;text-align:center">
      <img id="imagePreview" class="media-preview" alt="Image preview">
    </div>
  `;

  let zoom = 1;
  let rotation = 0;

  const image = root.querySelector("#imagePreview");

  function update() {
    image.style.transform =
      `scale(${zoom}) rotate(${rotation}deg)`;
  }

  root.querySelector("#imagePicker").onchange = e => {
    if (e.target.files[0]) {
      setImage(image, e.target.files[0]);
    }
  };

  root.querySelector("#zoomIn").onclick = () => {
    zoom = Math.min(zoom + .2, 4);
    update();
  };

  root.querySelector("#zoomOut").onclick = () => {
    zoom = Math.max(zoom - .2, .2);
    update();
  };

  root.querySelector("#rotate").onclick = () => {
    rotation += 90;
    update();
  };

  root.querySelector("#resetImage").onclick = () => {
    zoom = 1;
    rotation = 0;
    update();
  };

  const fileURL = root.dataset.fileUrl;

  if (fileURL) {
    image.src = fileURL;
  }
}

function setImage(image, file) {
  const url = URL.createObjectURL(file);
  image.src = url;
}

/* =====================================
   MEDIA PLAYER
===================================== */

function mediaApp(root) {
  root.innerHTML = `
    <h2>Media Player</h2>
    <input type="file" id="mediaPicker" accept="audio/*,video/*">
    <div id="mediaStage" style="margin-top:15px"></div>
  `;

  root.querySelector("#mediaPicker").onchange = e => {
    const file = e.target.files[0];
    if (file) renderFilePreview(root, "media", URL.createObjectURL(file), file.name);
  };

  if (root.dataset.fileUrl) {
    renderFilePreview(root, "media", root.dataset.fileUrl, root.dataset.fileName);
  }
}

/* =====================================
   FILE PREVIEW
===================================== */

function renderFilePreview(root, app, url, name) {
  const stage = root.querySelector("#mediaStage") ||
                root.querySelector("#imageStage") ||
                root;

  stage.replaceChildren();

  if (app === "images") {
    const image = document.createElement("img");
    image.src = url;
    image.className = "media-preview";
    image.alt = name;
    stage.appendChild(image);
  }

  if (app === "media") {
    const isVideo = /\.(mp4|webm|ogv|mov)$/i.test(name);

    const media = document.createElement(isVideo ? "video" : "audio");
    media.src = url;
    media.controls = true;
    media.className = "media-preview";
    media.style.width = "100%";

    if (isVideo) media.playsInline = true;

    stage.appendChild(media);
  }

  if (app === "pdf") {
    const frame = document.createElement("iframe");
    frame.src = url;
    frame.title = name;
    frame.style.width = "100%";
    frame.style.height = "100%";
    frame.style.minHeight = "320px";
    frame.style.border = "none";

    stage.appendChild(frame);
  }
}

/* =====================================
   PDF READER
===================================== */

function pdfApp(root) {
  root.innerHTML = `
    <h2>PDF Reader</h2>
    <input type="file" id="pdfPicker" accept="application/pdf">
    <div id="pdfStage" style="height:320px;margin-top:10px"></div>
    <p>PDF viewing uses your browser's built-in PDF support.</p>
  `;

  root.querySelector("#pdfPicker").onchange = e => {
    const file = e.target.files[0];
    if (file) renderFilePreview(root, "pdf", URL.createObjectURL(file), file.name);
  };

  if (root.dataset.fileUrl) {
    renderFilePreview(root, "pdf", root.dataset.fileUrl, root.dataset.fileName);
  }
}

/* =====================================
   PERSONALIZATION
===================================== */

function settingsApp(root) {
  root.innerHTML = `
    <h2>Personalization</h2>

    <div class="app-section">
      <h3>Accent color</h3>
      <input type="color" id="accentPicker" value="${settings.accent}">
    </div>

    <div class="app-section">
      <h3>Appearance</h3>
      <select id="themePicker">
        <option value="dark">Dark mode</option>
        <option value="light">Light mode</option>
      </select>
    </div>

    <div class="app-section">
      <h3>Wallpaper</h3>
      <button class="app-button" id="wallpaperPicker">Choose wallpaper</button>
      <button class="app-button secondary" id="defaultWallpaper">Default wallpaper</button>
    </div>

    <div class="app-section">
      <h3>Sound</h3>
      <label>
        <input type="checkbox" id="soundToggle">
        Enable startup sound
      </label>
    </div>

    <div class="app-section">
      <h3>Reset</h3>
      <button class="app-button secondary" id="resetSettings">Reset settings</button>
    </div>
  `;

  root.querySelector("#accentPicker").value = settings.accent;
  root.querySelector("#themePicker").value = settings.theme;
  root.querySelector("#soundToggle").checked = settings.sound;

  root.querySelector("#accentPicker").oninput = e => {
    settings.accent = e.target.value;
    applySettings();
    saveData();
  };

  root.querySelector("#themePicker").onchange = e => {
    settings.theme = e.target.value;
    applySettings();
    saveData();
  };

  root.querySelector("#soundToggle").onchange = e => {
    settings.sound = e.target.checked;
    saveData();
  };

  root.querySelector("#wallpaperPicker").onclick = () =>
    $("wallpaperInput").click();

  root.querySelector("#defaultWallpaper").onclick = () => {
    settings.wallpaper = "";
    applySettings();
    saveData();
  };

  root.querySelector("#resetSettings").onclick = () => {
    if (!confirm("Reset personalization settings?")) return;

    settings = {
      ...settings,
      accent: "#a970ff",
      theme: "dark",
      wallpaper: "",
      sound: true
    };

    applySettings();
    saveData();
    notify("Settings reset", "Default settings restored.");
    openApp("settings");
  };
}

$("wallpaperInput").onchange = e => {
  const file = e.target.files[0];
  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    notify("Wallpaper too large", "Choose an image under 2 MB.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    settings.wallpaper = reader.result;
    applySettings();
    saveData();
    notify("Wallpaper updated", "Your new wallpaper is active.");
  };

  reader.readAsDataURL(file);
  e.target.value = "";
};

/* =====================================
   WEB BROWSER
===================================== */

function browserApp(root) {
  root.innerHTML = `
    <h2>WebMaker Browser</h2>
    <p>Search the web or open a website.</p>
    <form class="browser-search" id="webSearch">
      <input id="webQuery" placeholder="Search Google or enter a URL">
      <button class="app-button">Go</button>
    </form>

    <div class="game-card">
      <h3>Quick access</h3>
      <button class="app-button secondary" data-url="https://www.google.com">Google</button>
      <button class="app-button secondary" data-url="https://www.wikipedia.org">Wikipedia</button>
      <button class="app-button secondary" data-url="https://www.youtube.com">YouTube</button>
    </div>

    <p>External websites open in a regular browser tab. This avoids sites that block embedded browsing.</p>
  `;

  root.querySelector("#webSearch").onsubmit = e => {
    e.preventDefault();

    const query = root.querySelector("#webQuery").value.trim();
    if (!query) return;

    const url = /^https?:\/\//i.test(query)
      ? query
      : "https://www.google.com/search?q=" + encodeURIComponent(query);

    window.open(url, "_blank", "noopener,noreferrer");
  };

  root.querySelectorAll("[data-url]").forEach(button => {
    button.onclick = () => window.open(
      button.dataset.url, "_blank", "noopener,noreferrer"
    );
  });
}

/* =====================================
   GAME CENTER
===================================== */

function gamesApp(root) {
  root.innerHTML = `
    <h2>Game Center</h2>
    <p>Add games hosted on websites you trust.</p>

    <input id="gameName" placeholder="Game name">
    <input id="gameURL" placeholder="https://example.github.io/game/">
    <button class="app-button" id="addGame">Add game</button>

    <div id="gameList" class="file-list"></div>
  `;

  root.querySelector("#addGame").onclick = () => {
    const name = root.querySelector("#gameName").value.trim();
    const url = root.querySelector("#gameURL").value.trim();

    if (!name || !validURL(url)) {
      notify("Invalid game", "Enter a name and valid HTTPS address.");
      return;
    }

    customApps.push({name, url, type:"game"});
    saveData();
    gamesApp(root);
    notify("Game added", name + " was added to Game Center.");
  };

  customApps.filter(app => app.type === "game").forEach(game => {
    const item = document.createElement("div");
    item.className = "game-card";

    const name = document.createElement("strong");
    name.textContent = game.name;

    const launch = createButton("Launch", () =>
      window.open(game.url, "_blank", "noopener,noreferrer")
    );

    const remove = createButton("Remove", () => {
      customApps = customApps.filter(app => app !== game);
      saveData();
      gamesApp(root);
    });

    item.append(name, launch, remove);
    root.querySelector("#gameList").appendChild(item);
  });
}

/* =====================================
   APP STORE
===================================== */

function storeApp(root) {
  root.innerHTML = `
    <h2>WebMaker App Store</h2>
    <p>Add web applications and launch them from WebMaker.</p>

    <input id="appName" placeholder="Application name">
    <input id="appURL" placeholder="HTTPS website URL">
    <button class="app-button" id="addWebApp">Add application</button>

    <div class="file-list" id="storeList"></div>
  `;

  root.querySelector("#addWebApp").onclick = () => {
    const name = root.querySelector("#appName").value.trim();
    const url = root.querySelector("#appURL").value.trim();

    if (!name || !validURL(url)) {
      notify("Invalid app", "Enter a name and valid HTTPS URL.");
      return;
    }

    customApps.push({name, url, type:"app"});
    saveData();
    storeApp(root);
  };

  customApps.filter(app => app.type === "app").forEach(app => {
    const item = document.createElement("div");
    item.className = "game-card";

    const name = document.createElement("strong");
    name.textContent = app.name;

    const launch = createButton("Open", () =>
      window.open(app.url, "_blank", "noopener,noreferrer")
    );

    const remove = createButton("Remove", () => {
      customApps = customApps.filter(x => x !== app);
      saveData();
      storeApp(root);
    });

    item.append(name, launch, remove);
    root.querySelector("#storeList").appendChild(item);
  });
}

function validURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/* =====================================
   RECYCLE BIN
===================================== */

function recycleApp(root) {
  root.innerHTML = `
    <h2>Recycle Bin</h2>
    <p>Deleted WebMaker documents appear here.</p>
    <div id="recycleList" class="file-list"></div>
    <button class="app-button secondary" id="emptyBin">Empty bin</button>
  `;

  recycleItems.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "file-item";

    const name = document.createElement("span");
    name.textContent = item.name;

    const restore = createButton("Restore", () => {
      downloadBlob(
        new Blob([item.content], {type:"text/plain"}),
        item.name
      );

      recycleItems.splice(index,1);
      saveData();
      recycleApp(root);
    });

    row.append(name, restore);
    root.querySelector("#recycleList").appendChild(row);
  });

  root.querySelector("#emptyBin").onclick = () => {
    if (!confirm("Permanently empty the Recycle Bin?")) return;

    recycleItems = [];
    saveData();
    recycleApp(root);
  };
}

/* =====================================
   EDUCATIONAL TERMINAL
===================================== */

function terminalApp(root) {
  root.innerHTML = `
    <h2>WebMaker Terminal</h2>
    <div id="terminalOutput" class="game-card">
      WebMaker OS Educational Terminal<br>
      Type help to see commands.
    </div>
    <form id="terminalForm" class="browser-search">
      <input id="terminalInput" placeholder="Enter command">
      <button class="app-button">Run</button>
    </form>
  `;

  root.querySelector("#terminalForm").onsubmit = e => {
    e.preventDefault();

    const input = root.querySelector("#terminalInput");
    const output = root.querySelector("#terminalOutput");
    const command = input.value.trim().toLowerCase();

    const commands = {
      help: "Commands: help, date, time, version, apps, clear, desktop",
      date: new Date().toDateString(),
      time: new Date().toLocaleTimeString(),
      version: "WebMaker OS " + BUILD_VERSION,
      apps: "Files, Notepad, Calculator, Browser, Game Center, Settings",
      desktop: desktops.join(", ")
    };

    if (command === "clear") {
      output.textContent = "";
    } else {
      output.textContent += "\n> " + input.value + "\n" +
        (commands[command] || "Unknown command. Type help.");
    }

    input.value = "";
  };
}

/* =====================================
   LIVE WEATHER - OPEN-METEO
===================================== */

async function checkWeather() {
  const city = settings.weatherCity || "Tokyo";

  $("weatherCity").value = city;
  $("weather").textContent = "Loading weather...";

  try {
    const geoURL =
      "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(city) + "&count=1&language=en&format=json";

    const geoResponse = await fetch(geoURL);
    if (!geoResponse.ok) throw new Error("City lookup failed");

    const geo = await geoResponse.json();

    if (!geo.results || !geo.results.length) {
      throw new Error("City not found");
    }

    const place = geo.results[0];

    const weatherURL =
      "https://api.open-meteo.com/v1/forecast?latitude=" +
      place.latitude +
      "&longitude=" + place.longitude +
      "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto";

    const response = await fetch(weatherURL);
    if (!response.ok) throw new Error("Weather unavailable");

    const data = await response.json();
    const current = data.current;

    const descriptions = {
      0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",
      45:"Fog",48:"Rime fog",51:"Light drizzle",53:"Drizzle",
      55:"Heavy drizzle",61:"Light rain",63:"Rain",65:"Heavy rain",
      71:"Light snow",73:"Snow",75:"Heavy snow",80:"Rain showers",
      81:"Rain showers",82:"Heavy showers",95:"Thunderstorm",
      96:"Thunderstorm with hail",99:"Thunderstorm with hail"
    };

    $("weather").textContent =
      place.name + ": " + current.temperature_2m + "°C · " +
      (descriptions[current.weather_code] || "Current conditions") +
      " · Feels like " + current.apparent_temperature + "°C";

  } catch (error) {
    $("weather").textContent =
      "Weather unavailable. Check your connection or city name.";

    console.warn("Weather error:", error);
  }
}

$("weatherButton").addEventListener("click", () => {
  const city = $("weatherCity").value.trim();

  if (!city) return;

  settings.weatherCity = city;
  saveData();
  checkWeather();
});

/* =====================================
   LOCK SCREEN
===================================== */

function lockSystem() {
  $("startMenu").classList.add("hidden");
  $("lockScreen").classList.remove("hidden");
}

$("lockButton").onclick = lockSystem;
$("unlockButton").onclick = () =>
  $("lockScreen").classList.add("hidden");

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    $("contextMenu").classList.add("hidden");
  }
});

/* =====================================
   NOTIFICATION CENTER
===================================== */

$("notificationButton").onclick = () => {
  $("notificationCenter").classList.toggle("hidden");
  $("startMenu").classList.add("hidden");
  renderNotifications();
};

$("clearNotifications").onclick = () => {
  notifications = [];
  renderNotifications();
};

$("lockButton").addEventListener("click", lockSystem);

/* =====================================
   DESKTOP CONTEXT MENU
===================================== */

$("desktop").addEventListener("contextmenu", event => {
  if (event.target.closest(".app-window")) return;

  event.preventDefault();

  const menu = $("contextMenu");
  menu.classList.remove("hidden");

  menu.style.left =
    Math.min(event.clientX, innerWidth - 200) + "px";

  menu.style.top =
    Math.min(event.clientY, innerHeight - 160) + "px";
});

$("contextMenu").addEventListener("click", event => {
  const action = event.target.dataset.action;
  if (!action) return;

  $("contextMenu").classList.add("hidden");

  if (action === "refresh") refreshDesktop();
  if (action === "notepad") openApp("notepad");
  if (action === "settings") openApp("settings");
  if (action === "lock") lockSystem();
});

document.addEventListener("click", event => {
  if (!event.target.closest("#contextMenu")) {
    $("contextMenu").classList.add("hidden");
  }
});

/* =====================================
   DESKTOP DRAG AND DROP
===================================== */

$("desktop").addEventListener("dragover", event => {
  event.preventDefault();
});

$("desktop").addEventListener("drop", event => {
  event.preventDefault();

  if (event.dataTransfer.files.length) {
    addFiles(event.dataTransfer.files);
    openApp("explorer");
  }
});

/* =====================================
   FILE ASSOCIATIONS
===================================== */

function openFileFromDesktop(file) {
  openLocalFile(file);
}

$("desktopIcons").addEventListener("dblclick", event => {
  const icon = event.target.closest("[data-app]");
  if (icon) openApp(icon.dataset.app);
});

/* =====================================
   VERSION CHECKER
===================================== */

const VERSION_URL = "version.json";

async function checkForUpdates() {
  try {
    const response = await fetch(
      VERSION_URL + "?_=" + Date.now(),
      {cache:"no-store"}
    );

    if (!response.ok) return;

    const data = await response.json();

    if (!data.version || data.version === BUILD_VERSION) return;

    pendingUpdate = data.version;

    $("updateNotice").classList.remove("hidden");

    if (!editorDirty) {
      notify("Update available", "A newer WebMaker version is ready.");
    }

  } catch (error) {
    // Missing version.json or restricted network:
    // continue running the current version.
    console.info("Version check unavailable.");
  }
}

function performUpdate() {
  if (!pendingUpdate) return;

  if (editorDirty) {
    notify("Update delayed", "Save or close your document before updating.");
    return;
  }

  const key = "webmaker-updated-" + pendingUpdate;

  if (sessionStorage.getItem(key)) return;

  sessionStorage.setItem(key, "true");

  const url = new URL(location.href);
  url.searchParams.set("update", pendingUpdate);
  url.searchParams.set("cache", Date.now());

  location.replace(url.toString());
}

$("updateButton").onclick = performUpdate;

$("dismissUpdate").onclick = () => {
  $("updateNotice").classList.add("hidden");
};

setInterval(checkForUpdates, 45000);

/* =====================================
   AUTO-SAVE AND UPDATE SAFETY
===================================== */

setInterval(() => {
  const editor = document.querySelector("#textEditor");

  if (editor) {
    localStorage.setItem("webmaker-draft", editor.value);
  }
}, 3000);

window.addEventListener("beforeunload", event => {
  if (editorDirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});

/* =====================================
   INITIALIZE
===================================== */

loadData();
renderDesktops();
renderNotifications();

checkForUpdates();

console.log(
  "%cWebMaker OS " + BUILD_VERSION,
  "color:#38ddf5;font-size:18px;font-weight:bold"
);
