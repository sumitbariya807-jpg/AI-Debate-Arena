// Runs untrusted code against stdin test cases in child processes.
// Isolation comes mainly from the container this service runs in (no network,
// read-only filesystem, non-root, no capabilities, memory/CPU/PID limits, and
// optionally the gVisor runtime; see docker-compose.yml). Per run we add: a
// fresh temp dir, an empty environment, a wall-clock timeout, CPU / file-size /
// open-file / address-space ulimits, capped output, and the whole process
// group is killed afterwards so nothing the program spawned survives.
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm, chown } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const NODE = process.execPath;
const JAVA_RUN = ['-Xmx192m', '-Xss32m', '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', '-XX:-UsePerfData', '-Xshare:auto', '-cp', '.', 'Main'];

// memKb: address-space cap for the program (ulimit -v). JVM and V8 reserve
// large virtual ranges up front, so they're bounded by heap flags instead.
export const LANGUAGES = {
  javascript: { label: 'JavaScript (Node 20)', file: 'main.js', run: [NODE, ['--max-old-space-size=128', '--disallow-code-generation-from-strings', 'main.js']] },
  python: { label: 'Python 3', file: 'main.py', run: [process.env.PYTHON_BIN || 'python3', ['-I', '-S', '-B', 'main.py']], memKb: 262144 },
  c: { label: 'C (gcc, C17)', file: 'main.c', compile: ['gcc', ['-O2', '-std=c17', '-pipe', '-o', 'main', 'main.c', '-lm']], run: ['./main', []], memKb: 262144 },
  cpp: { label: 'C++ (g++, C++17)', file: 'main.cpp', compile: ['g++', ['-O2', '-std=c++17', '-pipe', '-o', 'main', 'main.cpp']], run: ['./main', []], memKb: 262144 },
  java: { label: 'Java 17', file: 'Main.java', compile: ['javac', ['-J-Xmx256m', '-J-XX:+UseSerialGC', '-encoding', 'UTF-8', 'Main.java']], run: ['java', JAVA_RUN] },
};

const MAX_OUTPUT = 64 * 1024;
const MAX_CODE = 50_000;
const MAX_TESTS = 30;
const MAX_INPUT = 100_000;
const COMPILE_MS = Number(process.env.RUNNER_COMPILE_MS || 20_000);

const shQuote = (a) => "'" + String(a).split("'").join("'\\''") + "'";
const RUN_AS = process.env.RUNNER_RUN_AS || '';
const RUN_AS_UID = Number(process.env.RUNNER_RUN_AS_UID) || 0;
const useUlimit = () => process.platform !== 'win32' && process.env.RUNNER_ULIMIT !== '0';

function killGroup(child) {
  if (!child.pid) return;
  try {
    if (useUlimit()) process.kill(-child.pid, 'SIGKILL'); // whole process group
    else child.kill('SIGKILL');
  } catch {
    /* already gone */
  }
}

/** Spawns one process with limits. Resolves with its output; never rejects. */
function runProcess(cmd, args, { cwd, input = '', timeMs, memKb, cpuSec, maxOutput = MAX_OUTPUT }) {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    const limits = [`ulimit -t ${cpuSec}`, 'ulimit -f 4096', 'ulimit -n 64', ...(memKb ? [`ulimit -v ${memKb}`, 'ulimit -u 96'] : [])].join('; ');
    // RUNNER_RUN_AS (all-in-one image): run user code as a separate,
    // unprivileged user, so it can't signal or inspect the runner itself
    const shArgs = ['-c', `${limits} 2>/dev/null; exec ${[cmd, ...args].map(shQuote).join(' ')}`];
    const child = useUlimit()
      ? spawn(RUN_AS ? process.env.RUNNER_SU_EXEC || '/sbin/su-exec' : '/bin/sh', RUN_AS ? [RUN_AS, '/bin/sh', ...shArgs] : shArgs, {
          cwd,
          env: { PATH: '/usr/lib/jvm/default-jvm/bin:/usr/local/bin:/usr/bin:/bin', HOME: cwd, LANG: 'C.UTF-8' },
          stdio: 'pipe',
          detached: true, // own process group, so killGroup reaches grandchildren
        })
      : spawn(cmd, args, { cwd, env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT || '' }, stdio: 'pipe', windowsHide: true });
    let stdout = '';
    let stderr = '';
    let truncated = false;
    let timedOut = false;
    const cap = (buf, chunk) => {
      if (buf.length >= maxOutput) {
        truncated = true;
        return buf;
      }
      const s = buf + chunk.toString('utf8');
      if (s.length > maxOutput) {
        truncated = true;
        return s.slice(0, maxOutput);
      }
      return s;
    };
    child.stdout.on('data', (c) => {
      stdout = cap(stdout, c);
      if (truncated) killGroup(child);
    });
    child.stderr.on('data', (c) => {
      stderr = cap(stderr, c);
    });
    child.stdin.on('error', () => {});
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup(child);
    }, timeMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ stdout: '', stderr: `Could not start ${cmd}: ${err.code || err.message}`, exitCode: -1, timedOut: false, timeMs: 0, truncated: false, startFailed: true });
    });
    let endedAt = null;
    // When the main program exits, kill anything it left running in the
    // background; otherwise a child holding stdout open would stall 'close'.
    child.on('exit', () => {
      endedAt = process.hrtime.bigint();
      killGroup(child);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      killGroup(child);
      const ms = Number((endedAt ?? process.hrtime.bigint()) - started) / 1e6;
      resolve({
        stdout,
        stderr: stderr.slice(0, 4000),
        exitCode: code ?? (signal ? 137 : -1),
        signal: signal || null,
        timedOut: timedOut || signal === 'SIGXCPU',
        timeMs: Math.round(ms),
        truncated,
      });
    });
    child.stdin.end(input);
  });
}

export function validateRequest(body) {
  const { language, code, tests, timeLimitMs } = body || {};
  if (!Object.hasOwn(LANGUAGES, String(language))) return 'Unsupported language';
  if (typeof code !== 'string' || !code.trim() || code.length > MAX_CODE) return 'Code is empty or too long';
  if (!Array.isArray(tests) || !tests.length || tests.length > MAX_TESTS) return 'Between 1 and 30 tests are required';
  if (tests.some((t) => typeof t?.input !== 'string' || t.input.length > MAX_INPUT)) return 'Each test needs a string input';
  if (timeLimitMs !== undefined && !(Number.isInteger(timeLimitMs) && timeLimitMs >= 200 && timeLimitMs <= 10_000)) return 'timeLimitMs must be 200–10000';
  return null;
}

/**
 * Compiles (if needed) and runs the code once per test.
 * Returns { compile: { ok, output, timeMs } | null, results: [...] }.
 * When compilation fails, results is empty.
 */
export async function execute({ language, code, tests, timeLimitMs = 2000 }) {
  const lang = LANGUAGES[language];
  const dir = await mkdtemp(path.join(process.env.RUNNER_TMP || tmpdir(), 'run-'));
  try {
    await writeFile(path.join(dir, lang.file), code, 'utf8');
    if (RUN_AS_UID) {
      // The sandbox user owns only this run's directory
      await chown(dir, RUN_AS_UID, RUN_AS_UID);
      await chown(path.join(dir, lang.file), RUN_AS_UID, RUN_AS_UID);
    }
    let compile = null;
    if (lang.compile) {
      const [cmd, args] = lang.compile;
      const c = await runProcess(cmd, args, { cwd: dir, timeMs: COMPILE_MS, cpuSec: Math.ceil(COMPILE_MS / 1000), maxOutput: 16 * 1024 });
      const ok = c.exitCode === 0 && !c.timedOut;
      compile = { ok, output: (c.stderr || c.stdout).slice(0, 6000) || (c.timedOut ? 'Compilation timed out.' : ''), timeMs: c.timeMs, startFailed: Boolean(c.startFailed) };
      if (!ok) return { compile, results: [] };
    }
    // Java/JVM start-up is slow; give it extra wall-clock time, not extra CPU work
    const wall = timeLimitMs + (language === 'java' ? 1500 : 0);
    const cpuSec = Math.max(1, Math.ceil(wall / 1000) + 1);
    const [cmd, args] = lang.run;
    const results = [];
    for (const t of tests) {
      const r = await runProcess(cmd, args, { cwd: dir, input: t.input, timeMs: wall, memKb: lang.memKb, cpuSec });
      results.push(r);
      if (r.startFailed) break; // runtime missing: no point continuing
    }
    return { compile, results };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
