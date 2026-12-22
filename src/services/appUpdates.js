import { reactive } from "vue";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const ACTIVATION_TIMEOUT_MS = 20000;

export const appUpdateState = reactive({ available: false, applying: false });
let appUpdates;

function activateWorker(worker, serviceWorker, win) {
  return new Promise((resolve, reject) => {
    let requested = false;
    const finish = (error) => {
      win.clearTimeout(timeout);
      worker.removeEventListener("statechange", onChange);
      serviceWorker.removeEventListener("controllerchange", onChange);
      if (error) reject(error);
      else resolve();
    };
    const onChange = () => {
      if (serviceWorker.controller === worker) {
        finish();
      } else if (worker.state === "redundant") {
        finish(new Error("A instalação da atualização foi interrompida."));
      } else if (worker.state === "installed" && !requested) {
        requested = true;
        try {
          worker.postMessage({ type: "SKIP_WAITING" });
        } catch (error) {
          finish(error);
        }
      }
    };
    const timeout = win.setTimeout(() => finish(new Error("Tempo de ativação excedido.")), ACTIVATION_TIMEOUT_MS);
    worker.addEventListener("statechange", onChange);
    serviceWorker.addEventListener("controllerchange", onChange);
    onChange();
  });
}

function readWorkerVersion(worker, win) {
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = (version) => {
      win.clearTimeout(timeout);
      port1.close();
      resolve(version);
    };
    const timeout = win.setTimeout(() => finish(null), 2000);
    port1.onmessage = (event) => finish(event.data);
    try {
      worker.postMessage({ type: "KADEM_BUILD_ID" }, [port2]);
    } catch {
      finish(null);
    }
  });
}

export function createAppUpdates({
  version,
  baseUrl,
  state = reactive({ available: false, applying: false }),
  win = window,
  nav = navigator,
}) {
  const serviceWorker = nav.serviceWorker;
  const registrationPromise = serviceWorker?.register(`${baseUrl}sw.js`, {
    scope: baseUrl,
    updateViaCache: "none",
  }).catch((error) => {
    console.warn("[PWA] Falha ao registrar service worker.", error);
    return serviceWorker.getRegistration().catch(() => undefined);
  });

  let publishedVersion = version;
  let checking;
  let preparing;

  function prepareWorker() {
    if (!preparing) {
      preparing = Promise.resolve(registrationPromise)
        .then((registration) => registration?.update())
        .catch((error) => console.warn("[PWA] Falha ao baixar atualização.", error))
        .finally(() => { preparing = null; });
    }
    return preparing;
  }

  function check() {
    if (nav.onLine === false) return;
    if (!checking) {
      checking = win.fetch(`${baseUrl}app-version.json`, {
        cache: "no-store",
        signal: AbortSignal.timeout?.(8000),
      }).then(async (response) => {
        if (!response.ok) return;
        const manifest = await response.json();
        if (typeof manifest?.version !== "string" || !manifest.version) return;
        publishedVersion = manifest.version;
        state.available = publishedVersion !== version;
        if (state.available) void prepareWorker();
      }).catch(() => {
        // A rede pode estar indisponível mesmo quando o navegador informa que está online.
      }).finally(() => { checking = null; });
    }
    return checking;
  }

  async function apply() {
    if (!state.available || state.applying) return false;
    state.applying = true;
    try {
      const registration = await registrationPromise;
      if (serviceWorker?.controller && nav.onLine !== false && !registration?.waiting && !registration?.installing) {
        await prepareWorker();
      }
      const next = registration?.installing || registration?.waiting;
      if (next) {
        await activateWorker(next, serviceWorker, win);
      } else if (serviceWorker?.controller) {
        if (await readWorkerVersion(serviceWorker.controller, win) !== publishedVersion) {
          throw new Error("A nova versão ainda não está pronta.");
        }
      } else if (nav.onLine === false) {
        throw new Error("Sem conexão para recarregar a página.");
      }
      win.location.reload();
      return true;
    } catch (error) {
      state.applying = false;
      console.warn("[PWA] Falha ao aplicar atualização.", error);
      return false;
    }
  }

  return { state, check, apply };
}

export function initializeAppUpdates(version, baseUrl) {
  if (!version || appUpdates) return;
  appUpdates = createAppUpdates({ version, baseUrl, state: appUpdateState });
  const check = () => appUpdates.check();
  const checkWhenVisible = () => {
    if (document.visibilityState === "visible") void check();
  };
  void check();
  document.addEventListener("visibilitychange", checkWhenVisible);
  window.addEventListener("online", check);
  window.addEventListener("vite:preloadError", check);
  window.addEventListener("error", (event) => {
    if (event.target?.matches?.('script[src], link[rel="stylesheet"], link[rel="modulepreload"]')) void check();
  }, true);
  window.setInterval(checkWhenVisible, CHECK_INTERVAL_MS);
}

export function applyAppUpdate() {
  return appUpdates?.apply();
}
