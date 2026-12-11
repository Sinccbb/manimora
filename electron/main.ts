import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  getCollabHostInfo,
  startCollabHost,
  stopCollabHost,
} from './collabServer';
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
    title: 'Manimora',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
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

  const getAutosavePath = () => path.join(app.getPath('userData'), 'autosave.manimora');
  const getRecentPath = () => path.join(app.getPath('userData'), 'recent-projects.json');

  const recordRecentProject = async (filePath: string, name: string) => {
    try {
      let list: Array<{ filePath: string; name: string; updatedAt: number }> = [];
      try {
        const raw = await fs.readFile(getRecentPath(), 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        // first time
      }
      const filtered = list.filter((item) => item.filePath !== filePath);
      filtered.unshift({ filePath, name: name || path.basename(filePath), updatedAt: Date.now() });
      await fs.writeFile(getRecentPath(), JSON.stringify(filtered.slice(0, 8), null, 2), 'utf-8');
    } catch {
      // ignore non-critical recent list error
    }
  };

  const recoverMissingManimCaches = async (data: ProjectData) => {
    if (data && data.clips && typeof data.clips === 'object') {
      for (const clip of Object.values(data.clips)) {
        if (clip?.manim?.outputPath) {
          try {
            await fs.access(clip.manim.outputPath);
          } catch {
            clip.manim.outputPath = undefined;
            clip.manim.renderStatus = 'idle';
          }
        } else if (clip?.manim && clip.manim.renderStatus === 'rendering') {
          clip.manim.renderStatus = 'idle';
        }
      }
    }
    if (data && data.transitions && typeof data.transitions === 'object') {
      for (const tr of Object.values(data.transitions)) {
        if (tr?.renderedMorphPath) {
          try {
            await fs.access(tr.renderedMorphPath);
          } catch {
            tr.renderedMorphPath = undefined;
            tr.morphStatus = 'idle';
          }
        } else if (tr?.morphStatus === 'rendering') {
          tr.morphStatus = 'idle';
        }
      }
    }
  };

  ipcMain.handle(
    'project:save',
    async (
      _event,
      payload: { data: ProjectData; currentPath: string | null; saveAs?: boolean }
    ) => {
      try {
        let targetPath = payload.saveAs ? null : payload.currentPath;
        if (!targetPath) {
          const safeBase =
            (payload.data.settings.name || 'Untitled Project')
              .replace(/[<>:"/\\|?*]+/g, '_')
              .trim() || 'Untitled Project';
          const res = await dialog.showSaveDialog({
            title: 'Save ManiMora Project (.manimora)',
            defaultPath: `${safeBase}.manimora`,
            filters: [
              { name: 'ManiMora Project (*.manimora)', extensions: ['manimora'] },
              { name: 'Legacy JSON Project (*.json)', extensions: ['json'] },
            ],
          });
          if (res.canceled || !res.filePath) {
            return { canceled: true };
          }
          targetPath = res.filePath;
          if (
            !targetPath.toLowerCase().endsWith('.manimora') &&
            !targetPath.toLowerCase().endsWith('.json')
          ) {
            targetPath = `${targetPath}.manimora`;
          }
        }

        const savedName =
          !payload.data.settings.name ||
          payload.data.settings.name === 'Untitled Project'
            ? path
                .basename(targetPath)
                .replace(/\.(manimora\.json|manimora|json)$/i, '')
            : payload.data.settings.name;

        const savedData: ProjectData = {
          ...payload.data,
          settings: {
            ...payload.data.settings,
            name: savedName,
          },
        };

        await fs.writeFile(
          targetPath,
          JSON.stringify(savedData, null, 2),
          'utf-8'
        );
        await recordRecentProject(targetPath, savedName);
        await fs.rm(getAutosavePath(), { force: true }).catch(() => {});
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
        filters: [
          {
            name: 'ManiMora Project (*.manimora)',
            extensions: ['manimora', 'json'],
          },
          { name: 'All Files (*.*)', extensions: ['*'] },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { canceled: true };
      }
      const filePath = res.filePaths[0];
      const raw = await fs.readFile(filePath, 'utf-8');
      const data = JSON.parse(raw) as ProjectData;
      await recoverMissingManimCaches(data);
      await recordRecentProject(filePath, data?.settings?.name || path.basename(filePath));
      return { canceled: false, filePath, data };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Failed to open project',
      };
    }
  });

  ipcMain.handle('project:open-path', async (_event, filePath: string) => {
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const data = JSON.parse(raw) as ProjectData;
      await recoverMissingManimCaches(data);
      await recordRecentProject(filePath, data?.settings?.name || path.basename(filePath));
      return { canceled: false, filePath, data };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Failed to open project',
      };
    }
  });

  ipcMain.handle('project:autosave', async (_event, data: ProjectData) => {
    try {
      await fs.writeFile(getAutosavePath(), JSON.stringify(data), 'utf-8');
    } catch {
      // ignore autosave write errors
    }
  });

  ipcMain.handle('project:load-autosave', async () => {
    try {
      const p = getAutosavePath();
      const stat = await fs.stat(p);
      const raw = await fs.readFile(p, 'utf-8');
      const data = JSON.parse(raw) as ProjectData;
      await recoverMissingManimCaches(data);
      return { exists: true, data, updatedAt: stat.mtimeMs };
    } catch {
      return { exists: false };
    }
  });

  ipcMain.handle('project:clear-autosave', async () => {
    await fs.rm(getAutosavePath(), { force: true }).catch(() => {});
  });

  ipcMain.handle('project:get-recent', async () => {
    try {
      const raw = await fs.readFile(getRecentPath(), 'utf-8');
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  });

  ipcMain.handle(
    'export:choose-path',
    async (_event, defaultName: string, transparentOverlay = false) => {
      const baseName = defaultName || 'manimora-video';
      const res = await dialog.showSaveDialog({
        title: transparentOverlay
          ? 'Export Transparent Overlay (.webm)'
          : 'Export Video (.mp4)',
        defaultPath: transparentOverlay
          ? `${baseName}-overlay.webm`
          : `${baseName}.mp4`,
        filters: transparentOverlay
          ? [{ name: 'Transparent WebM (VP9 Alpha)', extensions: ['webm'] }]
          : [{ name: 'MP4 Video', extensions: ['mp4'] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true };
      return { canceled: false, filePath: res.filePath };
    }
  );

  ipcMain.handle('shell:show-in-folder', async (_event, filePath: string) => {
    if (filePath) {
      shell.showItemInFolder(path.resolve(filePath));
    }
  });

  ipcMain.handle(
    'voiceover:save',
    async (_event, payload: { data: Uint8Array; durationSec: number }) => {
      const voDir = path.join(app.getPath('userData'), 'manimora-voiceovers');
      await fs.mkdir(voDir, { recursive: true });
      const filePath = path.join(voDir, `voiceover_${Date.now()}.webm`);
      await fs.writeFile(filePath, Buffer.from(payload.data));
      return { filePath, duration: Math.max(0.5, payload.durationSec || 1) };
    }
  );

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

  ipcMain.handle('collab:start-host', async () => {
    return startCollabHost();
  });

  ipcMain.handle('collab:stop-host', async () => {
    return stopCollabHost();
  });

  ipcMain.handle('collab:get-host-info', async () => {
    return getCollabHostInfo();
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
