import { describe, expect, it, vi } from 'vitest';
import {
  connectOllamaServer,
  findOllamaExecutable,
  ollamaExecutableCandidates,
} from '../dev/llm/ollamaConnect.js';

describe('ollamaConnect', () => {
  it('looks for the Windows Ollama install without using a browser-supplied path', () => {
    const candidates = ollamaExecutableCandidates(
      { LOCALAPPDATA: 'C:\\Users\\birns\\AppData\\Local', ProgramFiles: 'C:\\Program Files' },
      'win32',
    );
    expect(candidates[0]).toContain('Programs');
    expect(candidates[0]).toContain('ollama.exe');
    expect(findOllamaExecutable({
      env: { LOCALAPPDATA: 'C:\\Users\\birns\\AppData\\Local' },
      platform: 'win32',
      exists: (file) => file.endsWith('ollama.exe'),
    })).toContain('ollama.exe');
  });

  it('does not start Ollama when the server is already online', async () => {
    const spawnImpl = vi.fn();
    const result = await connectOllamaServer({
      probe: async () => ({
        ok: true,
        provider: 'ollama',
        online: true,
        models: [],
        baseUrl: 'http://127.0.0.1:11434/v1',
      }),
      findExecutable: () => 'C:\\Ollama\\ollama.exe',
      spawnImpl,
    });
    expect(result.online).toBe(true);
    expect(result.started).toBe(false);
    expect(spawnImpl).not.toHaveBeenCalled();
  });

  it('starts ollama serve when the install exists and the server is offline', async () => {
    const spawnImpl = vi.fn(() => ({ unref() {} }));
    let calls = 0;
    const result = await connectOllamaServer({
      probe: async () => {
        calls += 1;
        return {
          ok: true,
          provider: 'ollama',
          online: calls > 1,
          models: [],
          baseUrl: 'http://127.0.0.1:11434/v1',
          message: calls > 1 ? null : 'offline',
        };
      },
      findExecutable: () => 'C:\\Users\\birns\\AppData\\Local\\Programs\\Ollama\\ollama.exe',
      spawnImpl,
      waitMs: 2000,
      pollMs: 10,
    });
    expect(spawnImpl).toHaveBeenCalledWith(
      'C:\\Users\\birns\\AppData\\Local\\Programs\\Ollama\\ollama.exe',
      ['serve'],
      expect.objectContaining({ detached: true, windowsHide: true }),
    );
    expect(result.online).toBe(true);
    expect(result.started).toBe(true);
  });

  it('asks for a download when Ollama is not installed', async () => {
    const spawnImpl = vi.fn();
    const result = await connectOllamaServer({
      probe: async () => ({
        ok: true,
        provider: 'ollama',
        online: false,
        models: [],
        message: 'offline',
      }),
      findExecutable: () => null,
      spawnImpl,
    });
    expect(spawnImpl).not.toHaveBeenCalled();
    expect(result.installed).toBe(false);
    expect(result.message).toMatch(/Download Ollama, then Connect/);
  });
});
