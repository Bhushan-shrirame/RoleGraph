import fsSync from 'node:fs';

export interface SandboxSpawnSpec {
  bin: string;
  args: string[];
  shell: boolean;
  sandboxed: boolean;
  mode: 'macos-seatbelt' | 'linux-bwrap' | 'unsandboxed';
}

function escapeSeatbeltString(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildSeatbeltProfile(realRoot: string, allowNetwork: boolean): string {
  const escRoot = escapeSeatbeltString(realRoot);
  const netRule = allowNetwork ? '(allow network*)' : '(deny network*)';
  return [
    '(version 1)',
    '(deny default)',
    '(allow process-exec process-fork signal sysctl-read mach-lookup)',
    '(allow file-read*',
    '  (subpath "/usr")',
    '  (subpath "/bin")',
    '  (subpath "/sbin")',
    '  (subpath "/System")',
    '  (subpath "/Library")',
    '  (subpath "/opt/homebrew")',
    '  (subpath "/usr/local")',
    '  (subpath "/dev")',
    '  (literal "/etc/hosts")',
    '  (literal "/etc/resolv.conf")',
    `  (subpath "${escRoot}")`,
    ')',
    '(allow file-write*',
    `  (subpath "${escRoot}")`,
    '  (literal "/dev/null")',
    '  (literal "/dev/tty")',
    ')',
    netRule,
  ].join('\n');
}

export function detectSandboxSupport(
  platform: NodeJS.Platform = process.platform
): { hasSandboxExec: boolean; hasBwrap: boolean } {
  if (platform === 'darwin') {
    return { hasSandboxExec: fsSync.existsSync('/usr/bin/sandbox-exec'), hasBwrap: false };
  }
  if (platform === 'linux') {
    const hasBwrap =
      fsSync.existsSync('/usr/bin/bwrap') || fsSync.existsSync('/bin/bwrap');
    return { hasSandboxExec: false, hasBwrap };
  }
  return { hasSandboxExec: false, hasBwrap: false };
}

export function buildSandboxedSpawn(
  command: string,
  realRoot: string,
  options: {
    allowNetwork?: boolean;
    platform?: NodeJS.Platform;
    hasSandboxExec?: boolean;
    hasBwrap?: boolean;
  } = {}
): SandboxSpawnSpec {
  const platform = options.platform ?? process.platform;
  const allowNetwork = Boolean(options.allowNetwork);
  const detected =
    options.hasSandboxExec !== undefined || options.hasBwrap !== undefined
      ? {
          hasSandboxExec: Boolean(options.hasSandboxExec),
          hasBwrap: Boolean(options.hasBwrap),
        }
      : detectSandboxSupport(platform);

  if (platform === 'darwin' && detected.hasSandboxExec) {
    const profile = buildSeatbeltProfile(realRoot, allowNetwork);
    return {
      bin: '/usr/bin/sandbox-exec',
      args: ['-p', profile, '/bin/sh', '-c', command],
      shell: false,
      sandboxed: true,
      mode: 'macos-seatbelt',
    };
  }

  if (platform === 'linux' && detected.hasBwrap) {
    const args = [
      '--ro-bind',
      '/usr',
      '/usr',
      '--ro-bind',
      '/bin',
      '/bin',
      '--ro-bind-try',
      '/lib',
      '/lib',
      '--ro-bind-try',
      '/lib64',
      '/lib64',
      '--ro-bind-try',
      '/etc',
      '/etc',
      '--dev',
      '/dev',
      '--proc',
      '/proc',
      '--tmpfs',
      '/tmp',
      '--bind',
      realRoot,
      realRoot,
      '--chdir',
      realRoot,
      '--die-with-parent',
    ];
    if (!allowNetwork) {
      args.push('--unshare-net');
    }
    args.push('--', '/bin/sh', '-c', command);
    return {
      bin: 'bwrap',
      args,
      shell: false,
      sandboxed: true,
      mode: 'linux-bwrap',
    };
  }

  return {
    bin: command,
    args: [],
    shell: true,
    sandboxed: false,
    mode: 'unsandboxed',
  };
}
