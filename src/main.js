import "./oils-base.css";
import "@xterm/xterm/css/xterm.css";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { checkSupport, createKernel, wispBackend } from "unkernel/web";

const overlayEl = document.getElementById("start-overlay");
const startBtn = document.getElementById("start-btn");
const sizeWarnEl = document.getElementById("size-warn");

const term = new Terminal({
  cursorBlink: true,
  fontSize: 14,
  theme: {
    background: "#f5f5f5",
    foreground: "#333333",
    cursor: "#333333",
    selectionBackground: "#d0e2d0",
    black: "#222222",
    red: "#8b0000",
    green: "#006400",
    yellow: "#795e00",
    blue: "#00008b",
    magenta: "#6a1b9a",
    cyan: "#006064",
    white: "#555555",
    brightBlack: "#777777",
  },
});
const fitAddon = new FitAddon();
term.loadAddon(fitAddon);
term.open(document.getElementById("terminal"));
fitAddon.fit();

let vm = null;
let currentPty = null;
let outputAbort = null;

async function startShell(shellName) {
  if (!vm) return;

  if (outputAbort) {
    outputAbort.abort();
    outputAbort = null;
  }
  if (currentPty) {
    try {
      await currentPty.close();
    } catch {
      // ignore close errors on shell switch
    }
    currentPty = null;
  }

  const pty = await vm.spawn(shellName, [], {
    cols: term.cols,
    rows: term.rows,
  });
  currentPty = pty;

  const ac = new AbortController();
  outputAbort = ac;

  pty.output
    .pipeTo(
      new WritableStream({
        write(chunk) {
          term.write(chunk);
        },
      }),
      { signal: ac.signal },
    )
    .catch(() => {});

  pty.ended.then((end) => {
    if (currentPty === pty) {
      term.writeln(`\r\n\x1b[90m[${shellName} exited: ${JSON.stringify(end)}]\x1b[0m`);
    }
  });
}

term.onData((data) => {
  if (currentPty) {
    currentPty.write(data);
  }
});

term.onResize(({ cols, rows }) => {
  if (currentPty) {
    currentPty.resize(cols, rows);
  }
});

window.addEventListener("resize", () => {
  fitAddon.fit();
});

async function boot() {
  overlayEl.hidden = true;
  term.writeln("\x1b[90m[1/4] Downloading oils-for-unix (2.5 MB)...\x1b[0m");

  const oilsResp = await fetch("./bin/oils-for-unix");
  if (!oilsResp.ok) {
    throw new Error(`Failed to fetch oils-for-unix: ${oilsResp.status}`);
  }
  const oilsBytes = new Uint8Array(await oilsResp.arrayBuffer());

  const params = new URLSearchParams(location.search);
  const wispUrl = params.get("wisp");

  term.writeln("\x1b[90m[2/4] Downloading unkernel.wasm (17 MB)...\x1b[0m");
  vm = await createKernel({
    distro: "./distros/alpine.erofs",
    mounts: {
      "/opt/oils": {
        "oils-for-unix": oilsBytes,
      },
    },
    ...(wispUrl ? { net: wispBackend(wispUrl) } : {}),
  });

  term.writeln("\x1b[90m[3/4] Installing osh and ysh...\x1b[0m");
  const setupCmd = [
    "cp /opt/oils/oils-for-unix /usr/local/bin/oils-for-unix",
    "chmod 755 /usr/local/bin/oils-for-unix",
    "ln -sf oils-for-unix /usr/local/bin/osh",
    "ln -sf oils-for-unix /usr/local/bin/ysh",
    "rm -f /home/user/README",
  ].join(" && ");

  const setup = await vm.exec("sh", ["-c", setupCmd], { user: "root" });
  if (setup.exitCode !== 0) {
    throw new Error(`Setup failed: ${setup.stderr}`);
  }

  const ver = await vm.exec("ysh", ["--version"]);
  const oilsTitle = ver.stdout.split(/\s{2,}|\t/)[0].trim() || "Oils";

  term.writeln("\x1b[32m[4/4] Ready!\x1b[0m\r\n");
  term.writeln(`${oilsTitle} (ysh / osh) on Alpine Linux in WebAssembly (unkernel)`);
  term.writeln("Run ysh, osh, or sh from the terminal. Try:");
  term.writeln("    var x = {a: 1}");
  term.writeln("    json write (x)\r\n");

  await startShell("ysh");
  term.focus();
}

async function init() {
  const support = await checkSupport();
  if (!support.ok) {
    startBtn.disabled = true;
    sizeWarnEl.textContent =
      "This browser lacks required WebAssembly JSPI support. Check caniuse.com for supported browsers.";
    term.writeln("\x1b[31mThis browser cannot run unkernel:\x1b[0m");
    for (const p of support.problems) {
      term.writeln(`  - ${p}`);
    }
    term.writeln("\r\nRequires WebAssembly JSPI. Check support on https://caniuse.com/?search=jspi");
    return;
  }

  startBtn.addEventListener("click", () => {
    startBtn.disabled = true;
    boot().catch((err) => {
      term.writeln(`\r\n\x1b[31mError: ${err?.message ?? err}\x1b[0m`);
      console.error(err);
    });
  });
}

init();
