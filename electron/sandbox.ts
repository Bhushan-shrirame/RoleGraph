import fsSync from 'node:fs';

export interface SandboxSpawnSpec {
  bin: string;
  args: string[];
  shell: boolean;
  sandboxed: boolean;
  mode: 'macos-seatbelt' | 'linux-bwrap' | 'docker' | 'unsandboxed';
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
): { hasSandboxExec: boolean; hasBwrap: boolean; hasDocker: boolean } {
  const hasDocker =
    fsSync.existsSync('/usr/local/bin/docker') ||
    fsSync.existsSync('/opt/homebrew/bin/docker') ||
    fsSync.existsSync('/usr/bin/docker');
  if (platform === 'darwin') {
    return {
      hasSandboxExec: fsSync.existsSync('/usr/bin/sandbox-exec'),
      hasBwrap: false,
      hasDocker,
    };
  }
  if (platform === 'linux') {
    const hasBwrap =
      fsSync.existsSync('/usr/bin/bwrap') || fsSync.existsSync('/bin/bwrap');
    return { hasSandboxExec: false, hasBwrap, hasDocker };
  }
  return { hasSandboxExec: false, hasBwrap: false, hasDocker };
}

export function buildSandboxedSpawn(
  command: string,
  realRoot: string,
  options: {
    allowNetwork?: boolean;
    preferDocker?: boolean;
    dockerImage?: string;
    platform?: NodeJS.Platform;
    hasSandboxExec?: boolean;
    hasBwrap?: boolean;
    hasDocker?: boolean;
  } = {}
): SandboxSpawnSpec {
  const platform = options.platform ?? process.platform;
  const allowNetwork = Boolean(options.allowNetwork);
  const detected =
    options.hasSandboxExec !== undefined ||
    options.hasBwrap !== undefined ||
    options.hasDocker !== undefined
      ? {
          hasSandboxExec: Boolean(options.hasSandboxExec),
          hasBwrap: Boolean(options.hasBwrap),
          hasDocker: Boolean(options.hasDocker),
        }
      : detectSandboxSupport(platform);

  if (options.preferDocker && detected.hasDocker) {
    const image = options.dockerImage || 'node:20-alpine';
    const args = ['run', '--rm', '-i', '--cpus=1', '--memory=1g'];
    if (!allowNetwork) {
      args.push('--network=none');
    }
    args.push('-v', `${realRoot}:/workspace`, '-w', '/workspace', image, 'sh', '-c', command);
    return {
      bin: 'docker',
      args,
      shell: false,
      sandboxed: true,
      mode: 'docker',
    };
  }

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
