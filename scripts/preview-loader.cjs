const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', '.loader-preview');

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const win = new BrowserWindow({
    width: 900,
    height: 900,
    show: false,
    webPreferences: { offscreen: true },
  });

  await win.loadURL('http://localhost:3457/loader-preview');
  const shots = [1200, 2400, 5200, 9000];
  let elapsed = 0;
  for (const at of shots) {
    await new Promise((resolve) => setTimeout(resolve, at - elapsed));
    elapsed = at;
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, `frame-${at}.png`), image.toPNG());
    console.log(`captured ${at}ms`);
  }
  app.quit();
});
