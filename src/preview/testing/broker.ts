import type { Broker, Intent } from "../sdk/index.ts";

type Route = () => unknown;

// Each instance models one host session. Only exact, reviewed paths have handlers.
export function mockBroker(
  routes: ReadonlyMap<string, Route>,
  authenticated = true,
) {
  const approved = new Map(routes);
  const paths: string[] = [];
  const requests: Intent[] = [];
  const broker: Broker = {
    async read() {
      throw new Error("No read fixture");
    },
    async fetch(path) {
      paths.push(path);
      const handle = approved.get(path);
      if (!handle) throw new Error("Path refused");
      if (!authenticated) throw new Error("Authentication refused");
      return handle();
    },
    async request(verb, ref) {
      requests.push({ verb, ref });
      return false;
    },
  };
  return { broker, paths, requests };
}

// One call per gate. Tests choose the completion order without clocks or sleeps.
export function delayedResponse<T = unknown>() {
  const started = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<T>();
  return {
    started: started.promise,
    handler() {
      started.resolve();
      return reply.promise;
    },
    resolve: reply.resolve,
    reject: reply.reject,
  };
}
