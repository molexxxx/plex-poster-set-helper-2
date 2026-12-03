import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { IpcMain, IpcMainInvokeEvent, OpenDialogOptions } from 'electron'
import { handlers } from '../handlers'
import type { SharedDataResult } from './types'

/**
 * Native folder picker for the shared data folder. A cancelled dialog
 * returns the unchanged status without an error.
 */
async function pickSharedFolder(event: IpcMainInvokeEvent): Promise<SharedDataResult> {
  const options: OpenDialogOptions = {
    title: 'Choose a folder for shared data',
    properties: ['openDirectory', 'createDirectory', 'promptToCreate'],
  }
  const parent = BrowserWindow.fromWebContents(event.sender)
  const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
  if (result.canceled || result.filePaths.length === 0) {
    return { ok: false, status: handlers.config.sharedData() }
  }
  return handlers.config.useSharedData(result.filePaths[0])
}

export function registerAppHandlers(_ipcMain: IpcMain) {
  ipcMain.handle('app:getVersion', () => handlers.app.getVersion())
  ipcMain.handle('app:getEnv', () => handlers.app.getEnv())
  ipcMain.handle('app:openExternal', (_e, url: string) => handlers.app.openExternal(url))
  ipcMain.handle('app:checkUpdate', () => handlers.app.checkUpdate())
  ipcMain.handle('app:installUpdate', () => handlers.app.installUpdate())
  ipcMain.handle('app:quitAndInstall', () => handlers.app.quitAndInstall())
  ipcMain.handle('app:openLogFolder', () => handlers.app.openLogFolder())
  ipcMain.handle('app:clearCaches', () => handlers.app.clearCaches())
  ipcMain.handle('app:animeListStatus', () => handlers.app.animeListStatus())
  ipcMain.handle('app:updateAnimeList', () => handlers.app.updateAnimeList())
  ipcMain.handle('applied:record', (_e, records) => handlers.applied.record(records))
  ipcMain.handle('applied:forget', (_e, itemKey: string) => handlers.applied.forget(itemKey))
  ipcMain.handle('config:get', () => handlers.config.get())
  ipcMain.handle('config:set', (_event, partial) => handlers.config.set(partial))
  ipcMain.handle('config:sharedData', () => handlers.config.sharedData())
  ipcMain.handle('config:useSharedData', (_event, dir: string) => handlers.config.useSharedData(dir))
  ipcMain.handle('config:pickSharedData', event => pickSharedFolder(event))
  ipcMain.handle('config:stopSharedData', () => handlers.config.stopSharedData())
}
