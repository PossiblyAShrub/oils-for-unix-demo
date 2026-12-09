import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createKernel } from "unkernel/node";

test("Alpine + Oils (osh & ysh) boot and run", async () => {
  const vm = await createKernel({
    distro: "public/distros/alpine.erofs",
    mounts: {
      "/opt/oils": {
        "oils-for-unix": fs.readFileSync("public/bin/oils-for-unix"),
      },
    },
  });

  try {
    const setup = await vm.exec(
      "sh",
      [
        "-c",
        [
          "cp /opt/oils/oils-for-unix /usr/local/bin/oils-for-unix",
          "chmod 755 /usr/local/bin/oils-for-unix",
          "ln -sf oils-for-unix /usr/local/bin/osh",
          "ln -sf oils-for-unix /usr/local/bin/ysh",
          "rm -f /home/user/README",
        ].join(" && "),
      ],
      { user: "root" },
    );
    assert.equal(setup.exitCode, 0);

    const osh = await vm.exec("osh", ["-c", "echo $((2 + 3))"]);
    assert.equal(osh.exitCode, 0);
    assert.equal(osh.stdout.trim(), "5");

    const ysh = await vm.exec("ysh", [
      "-c",
      "var x = {a: 1}; json write (x)",
    ]);
    assert.equal(ysh.exitCode, 0);
    assert.deepEqual(JSON.parse(ysh.stdout), { a: 1 });

    const readme = await vm.exec("test", ["-e", "/home/user/README"]);
    assert.notEqual(readme.exitCode, 0);
  } finally {
    vm.write("poweroff\n");
    await vm.exited;
  }
});
