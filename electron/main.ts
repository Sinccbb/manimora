import { app, BrowserWindow, dialog, ipcMain, net, protocol } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { cancelExport, exportProjectToMp4 } from './exporter';
import {
  fixManimViaGemini,
  generateManimViaGemini,
  hasEnvGeminiKey,
  loadSavedAIConfig,
  saveAIConfigToDisk,
  testGeminiKey,
} from './geminiAI';
import { cancelManimRender, renderManimClip } from './manimRunner';
import { probeEnvironment, probeMediaFile } from './mediaProbe';
import type {
  AIFixRequest,
  AIGenerateRequest,
  ExportRequest,
  ManimRenderRequest,
} from '../src/types/ipc';
import type { ProjectData } from '../src/types/project';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'manimora-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  const iconPath = path.join(__dirname, '../build/icon.ico');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#09090b',
    title: 'Manimora by Sinccbb (Limath)',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (
    process.env.NODE_ENV !== 'production' &&
    (process.env.VITE_DEV_SERVER_URL || !app.isPackaged)
  ) {
    const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
    mainWindow.loadURL(devUrl).catch(() => {
      mainWindow?.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  protocol.handle('manimora-media', (request) => {
    try {
      const url = new URL(request.url);
      const filePath = url.searchParams.get('path');
      if (!filePath) {
        return new Response('Missing path', { status: 400 });
      }
      return net.fetch(pathToFileURL(filePath).toString());
    } catch {
      return new Response('Invalid media URL', { status: 400 });
    }
  });

  ipcMain.handle('media:open-dialog', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Import Media Files',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Media Files',
          extensions: [
            'mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v',
            'mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac',
            'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif',
          ],
        },
        { name: 'All Files', extensions: ['*'] },
      ],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true, assets: [], errors: [] };
    }

    const assets = [];
    const errors: Array<{ filePath: string; message: string }> = [];

    for (const filePath of result.filePaths) {
      try {
        const asset = await probeMediaFile(filePath);
        assets.push(asset);
      } catch (err) {
        errors.push({
          filePath,
          message: err instanceof Error ? err.message : 'Failed to probe media',
        });
      }
    }

    return { canceled: false, assets, errors };
  });

  ipcMain.handle(
    'project:save',
    async (_event, payload: { data: ProjectData; currentPath: string | null }) => {
      try {
        let targetPath = payload.currentPath;
        if (!targetPath) {
          const res = await dialog.showSaveDialog({
            title: 'Save ManiMora Project',
            defaultPath: `${payload.data.settings.name || 'project'}.manimora.json`,
            filters: [{ name: 'ManiMora Project', extensions: ['manimora.json', 'json'] }],
          });
          if (res.canceled || !res.filePath) {
            return { canceled: true };
          }
          targetPath = res.filePath;
        }
        await fs.writeFile(targetPath, JSON.stringify(payload.data, null, 2), 'utf-8');
        return { canceled: false, filePath: targetPath };
      } catch (err) {
        return {
          canceled: false,
          error: err instanceof Error ? err.message : 'Failed to save project',
        };
      }
    }
  );

  ipcMain.handle('project:open', async () => {
    try {
      const res = await dialog.showOpenDialog({
        title: 'Open ManiMora Project',
        properties: ['openFile'],
        filters: [{ name: 'ManiMora Project', extensions: ['json'] }],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { canceled: true };
      }
      const filePath = res.filePaths[0];
      const raw = await fs.readFile(filePath, 'utf-8');
      const data = JSON.parse(raw) as ProjectData;
      return { canceled: false, filePath, data };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Failed to open project',
      };
    }
  });

  ipcMain.handle('export:choose-path', async (_event, defaultName: string) => {
    const res = await dialog.showSaveDialog({
      title: 'Export Video (.mp4)',
      defaultPath: `${defaultName || 'manimora-video'}.mp4`,
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    return { canceled: false, filePath: res.filePath };
  });

  ipcMain.handle('env:probe', async () => {
    return probeEnvironment();
  });

  ipcMain.handle('manim:render', async (event, req: ManimRenderRequest) => {
    return renderManimClip(req, (percent, message) => {
      event.sender.send('manim:progress', {
        clipId: req.clipId,
        percent,
        message,
      });
    });
  });

  ipcMain.handle('manim:cancel', async (_event, clipId: string) => {
    return cancelManimRender(clipId);
  });

  ipcMain.handle('export:run', async (event, req: ExportRequest) => {
    return exportProjectToMp4(req, (percent, message) => {
      event.sender.send('export:progress', { percent, message });
    });
  });

  ipcMain.handle('export:cancel', async () => {
    return cancelExport();
  });

  ipcMain.handle('ai:generate', async (_event, req: AIGenerateRequest) => {
    return generateManimViaGemini(req);
  });

  ipcMain.handle('ai:fix', async (_event, req: AIFixRequest) => {
    return fixManimViaGemini(req);
  });

  ipcMain.handle('ai:has-env-key', async () => {
    return hasEnvGeminiKey();
  });

  ipcMain.handle('ai:load-config', async () => {
    return loadSavedAIConfig();
  });

  ipcMain.handle(
    'ai:save-config',
    async (_event, cfg: { apiKey: string; model: string }) => {
      return saveAIConfigToDisk(cfg);
    }
  );

  ipcMain.handle(
    'ai:test-key',
    async (_event, cfg: { apiKey?: string; model?: string }) => {
      return testGeminiKey(cfg);
    }
  );

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
