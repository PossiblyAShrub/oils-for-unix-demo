import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

function findBrowser() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`No Chromium/Chrome binary found (checked: ${candidates.join(", ")})`);
}

async function waitForServer(url, child, getStderr, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `vite preview exited early (${child.exitCode}): ${getStderr()}`,
      );
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}. stderr: ${getStderr()}`);
}

test("Browser E2E: boots Alpine + Oils and runs ysh/osh", { timeout: 60000 }, async () => {
  const port = 4179;
  const url = `http://127.0.0.1:${port}/`;
  const viteBin = path.resolve("node_modules/vite/bin/vite.js");
  const preview = spawn(
    process.execPath,
    [viteBin, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let stderr = "";
  preview.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  let browser;
  try {
    await waitForServer(url, preview, () => stderr);
    browser = await chromium.launch({
      executablePath: findBrowser(),
      headless: true,
      args: ["--no-sandbox"],
    });

    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.locator("#start-btn").click();

    const termText = async () =>
      page.locator(".xterm-rows").evaluate((el) => el.innerText);

    try {
      await page.waitForFunction(
        () =>
          document.querySelector(".xterm-rows")?.innerText.includes("[4/4] Ready!"),
        null,
        { timeout: 30000 },
      );

      // Wait for ysh prompt (e.g. "ysh-0.38$ " or "$ ")
      await page.waitForFunction(
        () => {
          const text = document.querySelector(".xterm-rows")?.innerText ?? "";
          return text.split("json write (x)")[1]?.includes("$") ?? false;
        },
        null,
        { timeout: 15000 },
      );

      // Run YSH command
      await page.locator(".xterm-helper-textarea").focus();
      await page.keyboard.type("var x = {a: 1}", { delay: 10 });
      await page.keyboard.press("Enter");
      await page.keyboard.type("json write (x)", { delay: 10 });
      await page.keyboard.press("Enter");

      await page.waitForFunction(
        () => document.querySelector(".xterm-rows")?.innerText.includes('"a": 1'),
        null,
        { timeout: 15000 },
      );

      // Run OSH command
      await page.keyboard.type("osh -c 'echo E2E_OSH=$((2 + 3))'", { delay: 10 });
      await page.keyboard.press("Enter");

      await page.waitForFunction(
        () => document.querySelector(".xterm-rows")?.innerText.includes("E2E_OSH=5"),
        null,
        { timeout: 15000 },
      );
    } catch (err) {
      console.error("Terminal text on failure:\n", await termText());
      console.error("Console/page errors:", errors);
      throw err;
    }

    const finalText = await termText();
    assert.ok(finalText.includes('"a": 1'), "YSH JSON output missing");
    assert.ok(finalText.includes("E2E_OSH=5"), "OSH output missing");
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    if (preview.exitCode === null) {
      preview.kill("SIGTERM");
      await new Promise((resolve) => preview.once("exit", resolve));
    }
  }
});
