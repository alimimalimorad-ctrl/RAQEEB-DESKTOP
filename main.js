const { app, BrowserWindow, shell, session, dialog } = require("electron");
const path = require("node:path");

const APP_URL = "https://raqeeb-chi.vercel.app/";
const APP_HOST = "raqeeb-chi.vercel.app";
const TRUSTED_HOSTS = new Set([APP_HOST, "zrqhrsotcgxtnncfiaij.supabase.co"]);

function isTrustedAppUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" && TRUSTED_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function installPasswordVisibility(win) {
  const script = String.raw`(() => {
    if (location.hostname !== "${APP_HOST}") return;

    const enhance = () => {
      const inputs = document.querySelectorAll(
        'input[type="password"], input#password, input[name="password"]'
      );

      for (const input of inputs) {
        // The current web dashboard already renders its own password toggle.
        // Avoid adding a second eye button inside the Windows wrapper.
        if (input.id === "password" && document.getElementById("togglePassword")) continue;
        if (input.dataset.raqeebVisibilityReady === "1") continue;
        if (!input.parentElement) continue;

        const parent = input.parentElement;
        const style = getComputedStyle(parent);
        if (style.position === "static") parent.style.position = "relative";

        input.style.boxSizing = "border-box";
        input.style.paddingLeft = "92px";

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.textContent = "👁 إظهار";
        toggle.setAttribute("aria-label", "إظهار كلمة المرور");
        toggle.setAttribute("aria-pressed", "false");
        toggle.style.cssText =
          "position:absolute;left:8px;top:50%;transform:translateY(-50%);" +
          "z-index:20;border:0;border-radius:8px;padding:6px 9px;" +
          "background:#e8f1ef;color:#123b4b;font:600 13px Arial;cursor:pointer;";

        toggle.addEventListener("click", () => {
          const show = input.type === "password";
          input.type = show ? "text" : "password";
          toggle.textContent = show ? "🙈 إخفاء" : "👁 إظهار";
          toggle.setAttribute("aria-label", show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور");
          toggle.setAttribute("aria-pressed", String(show));
          input.focus();
        });

        parent.appendChild(toggle);
        input.dataset.raqeebVisibilityReady = "1";
      }
    };

    enhance();
    const observer = new MutationObserver(enhance);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener("pagehide", () => observer.disconnect(), { once: true });
  })();`;

  win.webContents.on("did-finish-load", () => {
    win.webContents.executeJavaScript(script).catch(() => {});
  });
}

async function showConnectionError(win) {
  if (win.isDestroyed()) return;
  const result = await dialog.showMessageBox(win, {
    type: "error",
    title: "تعذر الاتصال",
    message: "تعذر فتح منصة رقيب. تحقق من اتصال الإنترنت.",
    detail: "يمكنك إعادة المحاولة دون حذف بياناتك أو تغيير حسابك.",
    buttons: ["إعادة المحاولة", "إغلاق"],
    defaultId: 0,
    cancelId: 1
  });
  if (result.response === 0 && !win.isDestroyed()) {
    win.loadURL(APP_URL).catch(() => showConnectionError(win));
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 980,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    title: "رقيب",
    backgroundColor: "#f3f7f8",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.once("ready-to-show", () => win.show());
  installPasswordVisibility(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedAppUrl(url)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (!isTrustedAppUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  win.loadURL(APP_URL).catch(() => showConnectionError(win));
  return win;
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    let allowed = false;
    try {
      const requestingUrl = new URL(details?.requestingUrl || "");
      allowed = permission === "geolocation" &&
        requestingUrl.protocol === "https:" &&
        requestingUrl.hostname === APP_HOST;
    } catch {
      allowed = false;
    }
    callback(allowed);
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    try {
      const origin = new URL(requestingOrigin);
      return permission === "geolocation" &&
        origin.protocol === "https:" &&
        origin.hostname === APP_HOST;
    } catch {
      return false;
    }
  });

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
