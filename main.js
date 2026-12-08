const { app, BrowserWindow, shell, session, dialog } = require("electron");
const path = require("node:path");

const APP_URL = "https://raqeeb-chi.vercel.app/";

function isTrustedAppUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === "https:" &&
      (u.hostname === "raqeeb-chi.vercel.app" ||
       u.hostname === "zrqhrsotcgxtnncfiaij.supabase.co");
  } catch {
    return false;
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
  win.loadURL(APP_URL).catch(async () => {
    await dialog.showMessageBox(win, {
      type: "error",
      title: "تعذر الاتصال",
      message: "تعذر فتح منصة رقيب. تحقق من اتصال الإنترنت ثم أعد تشغيل البرنامج."
    });
  });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details && details.requestingUrl ? details.requestingUrl : "";
    const trustedOrigin = origin.startsWith("https://raqeeb-chi.vercel.app/");
    callback(permission === "geolocation" && trustedOrigin);
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const trustedOrigin = String(requestingOrigin || "").startsWith("https://raqeeb-chi.vercel.app");
    return permission === "geolocation" && trustedOrigin;
  });
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
