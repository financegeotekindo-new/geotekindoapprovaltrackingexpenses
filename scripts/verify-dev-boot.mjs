#!/usr/bin/env node
/**
 * v3.18.7 regression guard — "未配置站点守卫误伤 dev 启动"事故绝不允许再犯。
 *
 * 事故回顾（v3.18.6）：per-site 配置守卫的 fail() 放在 Vite `config` hook 里，
 * 对 `vite build` 和 `vite dev` 都生效；AI Studio 以 dev/preview（serve）方式
 * 运行，守卫在服务器启动前就抛错——应用从未有机会启动。此前验证只跑了
 * `vite build` 四档，从未在无本地配置下起过 `vite dev`。
 *
 * 本守卫的契约（gate.config.local.json 不存在、gate.config.json 为占位模板时）：
 *   1. `vite dev`（serve）必须能起：HTTP 200 + 页面可渲染 + 进程持续存活。
 *   2. `vite build` 必须拒绝：非零退出 + `[GATE] ... build stopped` 告警。
 * 两边都成立才 exit 0——任何一边倒了都算守卫失败。
 *
 * 运行：node scripts/verify-dev-boot.mjs（或 npm run verify:dev-boot）
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viteBin = path.join(rootDir, 'node_modules', '.bin', 'vite');
const localConfigPath = path.join(rootDir, 'gate.config.local.json');
const PORT = 4310;
const BOOT_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 500;

const fail = (msg) => {
  console.error('FAIL: ' + msg);
  process.exit(1);
};

// ---- 前置：本守卫只在"无本地配置"状态下有意义 -------------------------------
if (fs.existsSync(localConfigPath)) {
  fail(
    `gate.config.local.json 存在（${localConfigPath}）。\n` +
    '  本守卫必须在"本地配置缺失 + 占位模板"状态下运行，否则测不到真实契约。\n' +
    '  请先删除该文件再跑：rm gate.config.local.json'
  );
}

const spawnViteDev = () => {
  const child = spawn(viteBin, ['--port=' + PORT, '--strictPort', '--host=127.0.0.1'], {
    cwd: rootDir,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.setEncoding('utf-8');
  child.stderr.setEncoding('utf-8');
  return child;
};

const pollUntilHttpOk = async (child) => {
  const started = Date.now();
  const url = `http://127.0.0.1:${PORT}/`;
  let lastErr = '';
  while (Date.now() - started < BOOT_TIMEOUT_MS) {
    if (child.exitCode !== null) {
      fail(
        `dev server 进程提前退出（exitCode=${child.exitCode}），HTTP 200 从未达成。\n` +
        `  最后一次探测错误：${lastErr || '(无)'}`
      );
    }
    try {
      const res = await fetch(url);
      const body = await res.text();
      if (res.status === 200 && body.includes('id="root"')) {
        return body;
      }
      lastErr = `HTTP ${res.status}, body 含 id="root": ${body.includes('id="root"')}`;
    } catch (err) {
      lastErr = err.message;
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
  fail(`dev server ${BOOT_TIMEOUT_MS / 1000}s 内未就绪。最后一次探测错误：${lastErr}`);
};

(async () => {
  console.log('[1/2] 无 gate.config.local.json + 占位模板 —— vite dev 必须能起');
  const child = spawnViteDev();
  let devOutput = '';
  child.stdout.on('data', (d) => { devOutput += d; });
  child.stderr.on('data', (d) => { devOutput += d; });

  const body = await pollUntilHttpOk(child);

  if (child.exitCode !== null) {
    fail(`页面刚渲染进程就死了（exitCode=${child.exitCode}）——不算"能起"。`);
  }
  console.log('  PASS: HTTP 200 且页面含 id="root"（页面可渲染），进程仍存活');

  if (!devOutput.includes('gate-site-config')) {
    console.warn(
      '  WARN: 未在 dev 输出中捕获 gate-site-config 告警/提示（可能输出缓冲未刷新；契约核心是"能起"，此为软检查）'
    );
  } else {
    console.log('  PASS: dev 输出含 gate-site-config 提示（未配置站点有告警，不是静默）');
  }
  if (body.includes('GATE')) {
    console.log('  PASS: 页面内容含 GATE 应用标识');
  }

  const exited = new Promise((resolve) => child.on('exit', resolve));
  child.kill('SIGTERM');
  await exited;
  console.log('  PASS: dev server 已干净关闭（SIGTERM）');

  console.log('[2/2] 同一状态下 vite build 必须拒绝');
  const build = spawnSync(viteBin, ['build'], { cwd: rootDir, env: process.env, encoding: 'utf-8' });
  const buildOut = (build.stdout || '') + (build.stderr || '');
  if (build.status === 0) {
    fail(
      'vite build 在占位模板 + 无本地配置下 exit 0 —— 生产守卫被削弱了！\n' +
      '  契约是"能预览 ≠ 能发布"：未配置站点绝不能构建。'
    );
  }
  if (!buildOut.includes('build stopped')) {
    fail(`vite build 非零退出（${build.status}）但未见预期的 '[GATE] ... build stopped' 守卫信息。`);
  }
  console.log(`  PASS: vite build 被拒绝（exit ${build.status}），守卫信息完整`);

  console.log('\nRESULT: dev-boot guard 2/2 PASS');
  console.log('  契约成立：本地配置缺失时 serve 能起、build 拒绝。');
  process.exit(0);
})();
