import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { startServer } from '@iw/server'

app.setName('灵感写手')

let server: Awaited<ReturnType<typeof startServer>> | undefined
let window: BrowserWindow | undefined

autoUpdater.autoDownload = false
autoUpdater.autoInstallOnAppQuit = true

async function createWindow() {
  const webUrl = process.env.IW_WEB_URL
  const staticDir = webUrl
    ? undefined
    : app.isPackaged
      ? join(app.getAppPath(), 'web')
      : join(__dirname, '..', 'web')

  if (!webUrl) {
    if (app.isPackaged) {
      process.env.NODE_ENV ??= 'production'
      if (!process.env.IW_ENV_FILE) {
        const userEnv = join(app.getPath('userData'), '.env')
        if (existsSync(userEnv)) process.env.IW_ENV_FILE = userEnv
      }
    }
    if (!process.env.IW_ENV_FILE) {
      const candidate = join(process.cwd(), '.env')
      if (existsSync(candidate)) process.env.IW_ENV_FILE = candidate
    }
    server = await startServer({
      dataDir: join(app.getPath('userData'), 'data'),
      port: 0,
      staticDir,
    })
  }

  window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    title: '灵感写手',
    backgroundColor: '#f5f5f7',
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })

  window.once('ready-to-show', () => window?.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const url = webUrl ?? `http://127.0.0.1:${server?.port}`
  await window.loadURL(url)

  if (process.env.IW_SCREENSHOT) {
    await new Promise(resolve => setTimeout(resolve, 1200))
    const image = await window.webContents.capturePage()
    writeFileSync(process.env.IW_SCREENSHOT, image.toPNG())
    app.quit()
  }
}

app.whenReady().then(async () => {
  ipcMain.handle('iw:open-external', async (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
  })
  ipcMain.handle('iw:check-updates', async () => {
    if (!app.isPackaged) return { status: 'dev', message: '开发环境不检查更新', available: false, version: app.getVersion() }
    try {
      const result = await autoUpdater.checkForUpdates()
      const latest = result?.updateInfo?.version ?? app.getVersion()
      return {
        status: 'ok',
        available: latest !== app.getVersion(),
        version: latest,
        message: latest === app.getVersion() ? '已是最新版本' : `发现新版本 ${latest}`,
      }
    } catch (error) {
      return { status: 'error', available: false, version: app.getVersion(), message: error instanceof Error ? error.message : '检查更新失败' }
    }
  })
  ipcMain.handle('iw:install-update', async () => {
    if (!app.isPackaged) return { ok: false, message: '开发环境不安装更新' }
    try {
      await autoUpdater.downloadUpdate()
      autoUpdater.quitAndInstall()
      return { ok: true, message: '正在安装更新' }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : '安装更新失败' }
    }
  })

  try {
    await createWindow()
    if (app.isPackaged) void autoUpdater.checkForUpdates().catch(() => undefined)
  } catch (error) {
    dialog.showErrorBox('灵感写手启动失败', error instanceof Error ? error.message : String(error))
    app.quit()
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  server?.close()
  server = undefined
})
