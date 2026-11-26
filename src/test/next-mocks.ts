import { vi } from "vitest";
import { currentSession } from "./session-state";

export const headersMock = {
  headers: async () => new Headers({ "x-real-ip": "10.0.0.1" }),
  cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }),
};

export const cacheMock = {
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
};

export const authMock = {
  DISABLED_AUTH_PATHS: [] as string[],
  getAuth: () => ({
    api: {
      getSession: async () => currentSession(),
      signOut: async () => undefined,
    },
  }),
};
