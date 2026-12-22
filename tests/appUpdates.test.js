import { test } from "node:test";
import assert from "node:assert/strict";
import { createAppUpdates } from "../src/services/appUpdates.js";

function setup(serviceWorker) {
  let published = "deploy-a";
  let reloads = 0;
  const win = {
    setTimeout,
    clearTimeout,
    location: { reload: () => { reloads++; } },
    fetch: async (url, options) => {
      assert.equal(url, "/app-version.json");
      assert.equal(options.cache, "no-store");
      return { ok: true, json: async () => ({ version: published }) };
    },
  };
  const nav = { onLine: true, serviceWorker };
  const updates = createAppUpdates({ version: published, baseUrl: "/", win, nav });
  return { updates, nav, publish: (version) => { published = version; }, reloads: () => reloads };
}

test("avisa sobre um deploy na web e só recarrega por ação do usuário", async () => {
  const { updates, nav, publish, reloads } = setup();
  await updates.check();
  assert.equal(updates.state.available, false);

  publish("deploy-b");
  await updates.check();
  assert.equal(updates.state.available, true);
  assert.equal(reloads(), 0);

  nav.onLine = false;
  assert.equal(await updates.apply(), false);
  assert.equal(updates.state.applying, false);
  assert.equal(reloads(), 0);

  nav.onLine = true;
  assert.equal(await updates.apply(), true);
  assert.equal(await updates.apply(), false);
  assert.equal(reloads(), 1);
});

test("PWA baixa o worker em segundo plano e só recarrega após ativação solicitada", async () => {
  let requests = 0;
  const serviceWorker = new EventTarget();
  serviceWorker.controller = {};
  const worker = new EventTarget();
  worker.state = "installing";
  worker.postMessage = (message) => {
    assert.deepEqual(message, { type: "SKIP_WAITING" });
    requests++;
  };
  const registration = { update: async () => { registration.installing = worker; } };
  serviceWorker.register = async () => registration;
  const { updates, publish, reloads } = setup(serviceWorker);

  publish("deploy-b");
  await updates.check();
  assert.equal(updates.state.available, true);
  assert.equal(requests, 0);
  assert.equal(reloads(), 0);

  const applying = updates.apply();
  await Promise.resolve();
  assert.equal(updates.state.applying, true);
  assert.equal(requests, 0);

  worker.state = "installed";
  worker.dispatchEvent(new Event("statechange"));
  assert.equal(requests, 1);
  assert.equal(reloads(), 0);

  serviceWorker.controller = worker;
  serviceWorker.dispatchEvent(new Event("controllerchange"));
  assert.equal(await applying, true);
  assert.equal(reloads(), 1);
});

test("outra aba pode ativar a versão sem recarregar esta aba", async () => {
  const serviceWorker = new EventTarget();
  serviceWorker.controller = {};
  serviceWorker.register = async () => ({ update: async () => {} });
  const { updates, publish, reloads } = setup(serviceWorker);
  publish("deploy-b");
  await updates.check();
  serviceWorker.controller = {
    postMessage(message, [port]) {
      assert.deepEqual(message, { type: "KADEM_BUILD_ID" });
      port.postMessage("deploy-b");
      port.close();
    },
  };
  serviceWorker.dispatchEvent(new Event("controllerchange"));
  assert.equal(reloads(), 0);
  assert.equal(await updates.apply(), true);
  assert.equal(reloads(), 1);
});
