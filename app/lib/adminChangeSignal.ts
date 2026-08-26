const adminChangeChannel = "gnsrl-admin-change";

type AdminChange = {
  path: string;
  changedAt: number;
};

export const publishAdminChange = (path: string) => {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(adminChangeChannel);
  channel.postMessage({ path, changedAt: Date.now() } satisfies AdminChange);
  channel.close();
};

export const subscribeToAdminChanges = (listener: (change: AdminChange) => void) => {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return () => undefined;
  const channel = new BroadcastChannel(adminChangeChannel);
  channel.addEventListener("message", (event: MessageEvent<AdminChange>) => listener(event.data));
  return () => channel.close();
};
