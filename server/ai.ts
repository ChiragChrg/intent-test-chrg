// The one conduit client of this process, shared by every request and kept on globalThis so a reloaded
// module (tsx watch) reuses it instead of starting a second runtime. The client is started with the app's
// own environment: every run finds the model key saved in Intent Workspace by itself.
import { Client } from "../src/conduit/conduit.js";

const shared = globalThis as typeof globalThis & { conduitClient?: Promise<Client> | undefined };

export function conduit(): Promise<Client> {
  shared.conduitClient ??= Client.start({
    log: (line) => console.error(line),
  }).catch((err: unknown) => {
    shared.conduitClient = undefined; // the next request tries again
    throw err;
  });
  return shared.conduitClient;
}

export async function closeConduit(): Promise<void> {
  const client = shared.conduitClient;
  shared.conduitClient = undefined;
  if (client) await client.then((c) => c.close()).catch(() => undefined);
}
