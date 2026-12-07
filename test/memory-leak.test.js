import assert from "node:assert";
import { describe, it } from "node:test";

import { compile, getCompiler } from "./helpers/index.js";

/** @type {() => void} */
const { gc } = /** @type {{ gc: () => void }} */ (
  /** @type {unknown} */ (globalThis)
);

// a registry that is itself collected never calls back, so it lives here
/** @type {FinalizationRegistry<() => void>} */
const registry = new FinalizationRegistry((resolve) => resolve());

/**
 * @param {string} fixture the entry
 * @param {Record<string, unknown>} loaderOptions the loader's options
 * @returns {Promise<{ freed: Promise<void> }>} once the build ran without errors and its compiler closed, a promise settled when its compilation is collected
 */
const build = async (fixture = "./basic.less", loaderOptions = {}) => {
  const compiler = getCompiler(fixture, loaderOptions);
  /** @type {Promise<void> | undefined} */
  let freed;

  compiler.hooks.thisCompilation.tap("memory-leak-test", (compilation) => {
    // a finalizer, unlike `WeakRef#deref()`, never keeps its target alive
    freed = new Promise((resolve) => {
      registry.register(compilation, resolve);
    });
  });
  const stats = await compile(compiler);

  assert.deepStrictEqual(stats.compilation.errors, []);
  await new Promise((resolve) => {
    compiler.close(resolve);
  });

  return { freed: /** @type {Promise<void>} */ (freed) };
};

/**
 * @param {Promise<void>} freed settled once the target is collected
 * @returns {Promise<boolean>} whether it was collected within ten collections
 */
const collected = async (freed) => {
  const isFreed = freed.then(() => true);

  for (let round = 0; round < 10; round++) {
    gc();
    // the finalizer runs in a later task, so give it 50ms before collecting again
    const result = await Promise.race([
      isFreed,
      new Promise((resolve) => {
        setTimeout(() => resolve(false), 50);
      }),
    ]);

    if (result) return true;
  }

  return false;
};

describe("memory leak", { timeout: 30000 }, () => {
  it("should free the compilation once the compiler closed", async () => {
    // webpack's `loadLoader` keeps the first ES module loader call it made
    // (fixed in webpack itself), so warm up before the build that is checked
    await build();
    const { freed } = await build();

    assert.strictEqual(await collected(freed), true);
  });

  it("should keep a `@plugin` file manager when `less` reuses its plugin manager", async () => {
    const options = {
      webpackImporter: false,
      lessOptions: { reUsePluginManager: true, syncImport: true },
    };

    await build("./reuse-plugin-manager.less", options);
    // `less` installs a cached `@plugin` only once, so its file manager must stay
    await build("./reuse-plugin-manager.less", options);
  });
});
