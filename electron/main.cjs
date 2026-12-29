const { app, BrowserWindow } = require('electron');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

function createWindow() {
  const icon = join(__dirname, '../assets/brand/logo.png');
  const window = new BrowserWindow({
    title: 'V-Ampere · Galería de diseño',
    width: 1360,
    height: 900,
    minWidth: 720,
    minHeight: 620,
    backgroundColor: '#0d0d24',
    autoHideMenuBar: true,
    icon: existsSync(icon) ? icon : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());

  const devUrl = process.env.V_AMPERE_DEV_URL;
  const load = devUrl
    ? window.loadURL(devUrl)
    : window.loadFile(join(__dirname, '../dist/index.html'));
  load.catch((error) => {
    if (window.isDestroyed()) return;

    console.error('Unable to load the V-Ampere gallery. Run npm run build before npm start.', error);
    app.exit(1);
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
