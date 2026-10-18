import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import sharp from "sharp";

// Only DB responses are fixtures; opt in to real Storage without changing participant records.
const realStorage = process.env.STUDY_E2E_REAL_STORAGE === "1";
const storageUrl = process.env.SUPABASE_URL;
const storageKey = process.env.SUPABASE_SECRET_KEY;
if (realStorage) assert.ok(storageUrl && storageKey, "Real Storage requires Supabase server environment variables.");
const memberId = "00000000-0000-4000-8000-000000000001";
const member = { id: memberId, name: "업로드 테스트", display_order: 1, joined_on: "2026-10-12" };
const serverNow = new Date().toISOString();
const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
let study = null;
const objects = new Map();
const createdPaths = new Set();
const headers = { apikey: storageKey, Authorization: `Bearer ${storageKey}` };
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://127.0.0.1");
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    let result;
    if (url.pathname.startsWith("/storage/")) {
      if (request.method === "POST") createdPaths.add(url.pathname.replace("/storage/v1/object/study-checkins/", ""));
      if (realStorage) {
        const upstream = await fetch(`${storageUrl}${url.pathname}`, {
          method: request.method,
          headers: { ...headers, "Content-Type": request.headers["content-type"] ?? "application/json" },
          body: body.length ? body : undefined,
        });
        response.writeHead(upstream.status, { "Content-Type": upstream.headers.get("content-type") ?? "application/json" });
        response.end(Buffer.from(await upstream.arrayBuffer()));
        return;
      }
      const path = url.pathname.replace(/^\/storage\/v1\/object\/(public\/)?study-checkins\/?/, "");
      if (request.method === "POST") objects.set(path, body);
      if (request.method === "GET") {
        response.writeHead(objects.has(path) ? 200 : 404, { "Content-Type": "image/webp" });
        response.end(objects.get(path));
        return;
      }
      if (request.method === "DELETE") for (const path of JSON.parse(body).prefixes) objects.delete(path);
      result = {};
    } else if (url.pathname.endsWith("/rpc/get_server_clock")) result = { date, serverNow };
    else if (url.pathname.endsWith("/rpc/get_member_deadline_status")) result = { date, serverNow, currentTime: "08:00", nextTime: null, effectiveFrom: null, canChange: true, changedThisMonth: false };
    else if (url.pathname.endsWith("/rpc/save_study_checkin")) {
      const args = JSON.parse(body);
      study = { id: crypto.randomUUID(), member_id: memberId, date, image_path: args.p_image_path, submitted_at: study?.submitted_at ?? serverNow, updated_at: serverNow, request_id: args.p_request_id, version: (study?.version ?? 0) + 1 };
      result = study;
    } else if (url.pathname.endsWith("/members")) result = [member];
    else if (url.pathname.endsWith("/member_participation_periods")) result = [{ member_id: memberId, starts_on: member.joined_on, ends_on: null }];
    else if (url.pathname.endsWith("/study_checkins")) result = study ? [study] : [];
    else if (url.pathname.endsWith("/wake_deadline_history")) result = [{ member_id: memberId, deadline_time: "08:00", effective_from: "2026-10-12" }];
    else if (url.pathname.endsWith("/wake_checkins") || url.pathname.endsWith("/weekly_success_targets")) result = [];
    else throw new Error(`Unexpected test endpoint: ${url.pathname}`);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(result));
  } catch {
    response.writeHead(500);
    response.end("Test backend failed");
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const backend = `http://127.0.0.1:${server.address().port}`;
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3100"], {
  env: { ...process.env, SUPABASE_URL: backend, SUPABASE_PUBLISHABLE_KEY: "test", SUPABASE_SECRET_KEY: "test" },
  stdio: ["ignore", "pipe", "pipe"],
});
let appLog = "";
app.stdout.on("data", data => { appLog += data; });
app.stderr.on("data", data => { appLog += data; });
const runCli = async (...args) => {
  const { stdout, stderr } = await promisify(execFile)("npx", ["--yes", "--package", "@playwright/cli", "playwright-cli", "-s=study-upload-test", ...args], { maxBuffer: 1024 * 1024 });
  await writeFile(`output/playwright/${args[0]}.log`, stdout + stderr);
  assert.ok(!stdout.includes("### Error"), stdout);
  return stdout;
};

try {
  await mkdir("output/playwright", { recursive: true });
  await sharp({ create: { width: 120, height: 80, channels: 3, background: "#fc6d2b" } }).png().toFile("output/playwright/sample.png");
  await sharp("output/playwright/sample.png").jpeg().toFile("output/playwright/sample.jpg");
  await sharp("output/playwright/sample.png").webp().toFile("output/playwright/sample.webp");
  // Public libheif test fixture; keep the downloaded binary out of Git.
  const fixture = await fetch("https://raw.githubusercontent.com/strukturag/libheif/master/tests/data/rainbow-451x461.heic");
  assert.ok(fixture.ok, "HEIC fixture download failed");
  await writeFile("output/playwright/sample.heic", Buffer.from(await fixture.arrayBuffer()));
  await writeFile("output/playwright/corrupt.jpg", "This is not an image");
  for (let attempt = 0; attempt < 120; attempt++) {
    const ready = await fetch("http://127.0.0.1:3100/api/members").catch(() => null);
    if (ready?.ok) break;
    if (app.exitCode !== null || attempt === 119) throw new Error(`Test app did not start: ${appLog}`);
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  const browserCode = `async (page) => {
    const check = (value, message) => { if (!value) throw new Error(message); };
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.toBlob = () => { throw new Error('Browser conversion is unavailable'); };
      window.createImageBitmap = () => { throw new Error('Browser conversion is unavailable'); };
    });
    await page.goto('http://127.0.0.1:3100/certify');
    await page.getByRole('combobox').selectOption('${memberId}');
    for (const extension of ['jpg', 'png', 'webp', 'heic']) {
      await page.locator('#study-image').setInputFiles('output/playwright/sample.' + extension);
      const pending = page.waitForResponse(r => r.url().endsWith('/api/study-checkins') && r.request().method() === 'POST');
      await page.getByRole('button', {name:'업로드 테스트 님으로 취준 인증하기', exact:true}).click();
      const response = await pending;
      check(response.ok(), extension + ': upload failed: ' + await response.text());
      const data = await response.json();
      check(data.checkin.imageUrl.endsWith('.webp'), extension + ': saved extension');
      const image = await page.request.get(data.checkin.imageUrl);
      check(image.ok(), extension + ': stored image download');
      check(image.headers()['content-type'].startsWith('image/webp'), extension + ': stored MIME');
      const bytes = await image.body();
      check(bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP', extension + ': actual WebP signature');
      check(bytes.length <= 3 * 1024 * 1024, extension + ': output limit');
      await page.reload();
      const saved = page.getByRole('img', {name:'업로드 테스트 님의 오늘 취준 인증', exact:true});
      await saved.waitFor({state:'visible'});
      await saved.evaluate(img => img.decode());
      check(await saved.getAttribute('src') === data.checkin.imageUrl, extension + ': persisted after reload');
      console.log(extension + ' -> WebP: upload, Storage MIME/signature and reload passed (' + bytes.length + ' bytes)');
    }
    await page.locator('#study-image').setInputFiles('output/playwright/corrupt.jpg');
    const rejected = page.waitForResponse(r => r.url().endsWith('/api/study-checkins') && r.request().method() === 'POST');
    await page.getByRole('button', {name:'업로드 테스트 님으로 취준 인증하기', exact:true}).click();
    check((await rejected).status() === 415, 'Corrupt image must be rejected');
    await page.getByRole('alert').filter({hasText:'손상된 파일'}).waitFor();
    await page.reload();
    await page.getByRole('img', {name:'업로드 테스트 님의 오늘 취준 인증', exact:true}).waitFor();
    await page.screenshot({path:'output/playwright/study-upload-e2e.png', fullPage:true});
    let updateStage = 'version endpoint';
    try {
      const versionResponse = await page.request.get('http://127.0.0.1:3100/api/app-version');
      check(versionResponse.headers()['cache-control'].includes('no-store'), 'Version endpoint must bypass caches');
      const currentVersion = (await versionResponse.json()).version;
      check(typeof currentVersion === 'string' && currentVersion.length > 0, 'Build version is required');
      let latestVersion = currentVersion;
      let versionStatus = 200;
      let versionChecks = 0;
      let reloads = 0;
      await page.route('**/api/app-version', async route => {
        versionChecks++;
        await route.fulfill({status:versionStatus, json:{version:latestVersion}});
      });
      page.on('request', request => {
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
          reloads++;
          latestVersion = currentVersion;
        }
      });
      const focusAndCheck = async () => {
        const checked = page.waitForResponse(r => r.url().endsWith('/api/app-version'), {timeout:5000});
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await checked;
        await page.waitForTimeout(150);
      };
      const nextReload = () => page.waitForEvent('domcontentloaded');
      updateStage = 'same build focus';
      await focusAndCheck();
      check(reloads === 0, 'Same build must not reload');
      versionStatus = 503;
      updateStage = 'failed check focus';
      await focusAndCheck();
      check(reloads === 0, 'Failed version check must not reload');
      versionStatus = 200;
      latestVersion = 123;
      updateStage = 'invalid check focus';
      await focusAndCheck();
      check(reloads === 0, 'Invalid version response must not reload');
      latestVersion = currentVersion;
      await page.clock.install();
      const idleChecks = versionChecks;
      await page.clock.fastForward(31_000);
      await page.waitForTimeout(150);
      check(versionChecks === idleChecks, 'There must be no periodic version polling');
      latestVersion = 'test-new-deployment';
      updateStage = 'return to idle app';
      const returnedToApp = nextReload();
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', {bubbles:true})));
      await returnedToApp;
      await page.getByRole('img', {name:'업로드 테스트 님의 오늘 취준 인증', exact:true}).waitFor();
      check(reloads === 1, 'Returning to an idle app must apply the new build');
      await page.locator('summary').click();
      await page.locator('#deadline-input').fill('09:15');
      updateStage = 'deadline draft refetch';
      latestVersion = 'test-new-deployment';
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await page.clock.fastForward(31_000);
      const refetched = page.waitForResponse(r => r.url().includes('/today'), {timeout:5000});
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', {configurable:true, value:'hidden'});
        document.dispatchEvent(new Event('visibilitychange', {bubbles:true}));
        Object.defineProperty(document, 'visibilityState', {configurable:true, value:'visible'});
        document.dispatchEvent(new Event('visibilitychange', {bubbles:true}));
      });
      await page.clock.runFor(200);
      await refetched;
      await page.waitForTimeout(150);
      check(reloads === 1, 'Unsaved deadline must block app updates');
      check(await page.locator('#deadline-input').inputValue() === '09:15', 'Refetch must preserve the deadline draft');
      await page.route('**/api/wake-deadlines', route => route.fulfill({json:{
        date:'${date}', serverNow:'${serverNow}', deadline:{currentTime:'08:00',nextTime:'09:15',effectiveFrom:'${date}',canChange:false,changedThisMonth:true}
      }}));
      const deadlineSaved = nextReload();
      updateStage = 'save deadline';
      await page.getByRole('button', {name:'내일부터 적용', exact:true}).click();
      await deadlineSaved;
      await page.getByRole('img', {name:'업로드 테스트 님의 오늘 취준 인증', exact:true}).waitFor();
      check(reloads === 2, 'Saving the deadline must resume the deferred update');
      await page.locator('#study-image').setInputFiles('output/playwright/sample.png');
      updateStage = 'upload protection';
      latestVersion = 'test-new-deployment';
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await page.waitForTimeout(150);
      check(reloads === 2, 'Selected photo must block app updates');
      let releaseUpload;
      const uploadGate = new Promise(resolve => { releaseUpload = resolve; });
      await page.route('**/api/study-checkins', async route => { await uploadGate; await route.continue(); });
      const uploadCompleted = page.waitForResponse(r => r.url().endsWith('/api/study-checkins') && r.request().method() === 'POST');
      await page.getByRole('button', {name:'업로드 테스트 님으로 취준 인증하기', exact:true}).click();
      await page.getByRole('button', {name:'WebP 변환·저장 중…', exact:true}).waitFor();
      await page.getByRole('combobox').selectOption('');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await page.waitForTimeout(150);
      check(reloads === 2, 'Pending upload must block updates even after changing members');
      const uploadSaved = nextReload();
      releaseUpload();
      check((await uploadCompleted).ok(), 'Deferred upload must finish successfully');
      await uploadSaved;
      await page.getByRole('combobox').selectOption('${memberId}');
      await page.getByRole('img', {name:'업로드 테스트 님의 오늘 취준 인증', exact:true}).waitFor();
      check(reloads === 3, 'Completed upload must resume the deferred update');
      await page.screenshot({path:'output/playwright/app-update-e2e.png', fullPage:true});
    } catch (error) {
      await page.screenshot({path:'output/playwright/app-update-failure.png', fullPage:true});
      throw new Error(updateStage + ': ' + error.message);
    }
    return 'STUDY_UPLOAD_E2E_PASSED';
  }`;
  await writeFile("output/playwright/browser-test.txt", browserCode);
  await runCli("open", "http://127.0.0.1:3100/certify");
  const output = await runCli("run-code", "--filename", "output/playwright/browser-test.txt");
  assert.match(output, /### Result\s+"STUDY_UPLOAD_E2E_PASSED"/);
  console.log('App update E2E passed: return-to-app update, no polling, same/failed/invalid version checks, deadline draft/refetch/save, selected photo and pending upload protection.');
  const objectCount = createdPaths.size;
  for (const [name, type, bytes] of [
    ["empty.jpg", "image/jpeg", new Uint8Array()],
    ["large.jpg", "image/jpeg", new Uint8Array(4 * 1024 * 1024 + 1)],
    ["fake.jpg", "image/jpeg", '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'],
    ["corrupt.heic", "image/heic", "not a HEIC file"],
  ]) {
    const form = new FormData();
    form.set("memberId", memberId);
    form.set("requestId", crypto.randomUUID());
    form.set("file", new File([bytes], name, { type }));
    const rejected = await fetch("http://127.0.0.1:3100/api/study-checkins", { method: "POST", body: form });
    assert.equal(rejected.status, 415, `${name} must be rejected`);
  }
  assert.equal(createdPaths.size, objectCount, "Rejected files must not reach Storage");
  console.log(`Study upload E2E passed: JPG, PNG, WebP, HEIC; corrupt, empty, oversized and disguised files rejected; ${realStorage ? "real Supabase" : "local fixture"} Storage; fixture DB.`);
} finally {
  await runCli("close").catch(() => {});
  app.kill("SIGTERM");
  try {
    if (realStorage && createdPaths.size) {
      const cleanup = await fetch(`${storageUrl}/storage/v1/object/study-checkins`, {
        method: "DELETE", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: [...createdPaths] }),
      });
      assert.ok(cleanup.ok, "Failed to clean up E2E-generated Storage objects");
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
    await writeFile("output/playwright/app.log", appLog);
  }
}
