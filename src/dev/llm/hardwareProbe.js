/**
 * Lightweight hardware hints for model recommendations (Node only, no new deps).
 */
import os from 'node:os';

/**
 * @returns {{ totalMemGb: number, cpuCount: number, platform: string, vramGb: number|null }}
 */
export function probeHardware() {
  const totalMemGb = Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10;
  return {
    totalMemGb,
    cpuCount: os.cpus()?.length || 0,
    platform: os.platform(),
    /** Exact VRAM needs vendor tools; leave null and tier from RAM. */
    vramGb: null,
  };
}
