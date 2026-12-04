import { defineStore } from "pinia";

import { authApi } from "../api/auth";
import { ApiError, getErrorMessage } from "../api/client";
import type { LoginPayload, User } from "../types/api";
import { authTokenStorage } from "../utils/token";

// 上次校验通过的用户信息缓存：有 token 且有缓存时直接进入页面、后台重新校验，
// 避免每次整页加载都等待 /auth/me（PWA 冷启动、弱网/离线时尤其明显）。
// 真正过期时任意请求的 401 会由全局 unauthorizedHandler 清理会话并跳登录页。
const CACHED_USER_STORAGE_KEY = "uika_book.auth-user";

function readCachedUser(): User | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(CACHED_USER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<User>;
    return typeof parsed.id === "number" && typeof parsed.username === "string" ? (parsed as User) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: User | null) {
  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    if (user) {
      localStorage.setItem(CACHED_USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

interface AuthState {
  token: string | null;
  user: User | null;
  initialized: boolean;
  restorePending: boolean;
  loginPending: boolean;
  errorMessage: string | null;
  bootstrapPromise: Promise<void> | null;
}

function createAuthState(): AuthState {
  return {
    token: authTokenStorage.get(),
    user: null,
    initialized: false,
    restorePending: false,
    loginPending: false,
    errorMessage: null,
    bootstrapPromise: null,
  };
}

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => createAuthState(),
  getters: {
    hasToken: (state) => Boolean(state.token),
    isAuthenticated: (state) => Boolean(state.token && state.user),
    isRestoringSession: (state) => state.restorePending,
  },
  actions: {
    async ensureReady() {
      if (this.initialized) {
        return;
      }

      if (!this.bootstrapPromise) {
        this.bootstrapPromise = this.bootstrap().finally(() => {
          this.bootstrapPromise = null;
        });
      }

      await this.bootstrapPromise;
    },
    async bootstrap() {
      if (!this.token) {
        this.initialized = true;
        this.restorePending = false;
        return;
      }

      const cachedUser = readCachedUser();
      if (cachedUser) {
        // 乐观恢复：立即放行路由，后台校验。
        this.user = cachedUser;
        this.initialized = true;
        void this.revalidate();
        return;
      }

      this.restorePending = true;

      try {
        this.user = await authApi.getCurrentUser();
        writeCachedUser(this.user);
        this.errorMessage = null;
      } catch (error) {
        const message = error instanceof ApiError && error.status === 401
          ? "Your session has expired. Please log in again."
          : getErrorMessage(error);

        this.clearAuth();
        this.errorMessage = message;
      } finally {
        this.restorePending = false;
        this.initialized = true;
      }
    },
    /** 后台校验缓存会话：401 由全局处理跳登录；网络异常时保留缓存，支持离线继续使用。 */
    async revalidate() {
      try {
        const user = await authApi.getCurrentUser();
        if (this.token) {
          this.user = user;
          writeCachedUser(user);
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          this.clearAuth();
        }
      }
    },
    async login(payload: LoginPayload) {
      this.loginPending = true;
      this.errorMessage = null;

      try {
        const tokenResponse = await authApi.login(payload);
        this.setToken(tokenResponse.access_token);
        this.user = await authApi.getCurrentUser();
        writeCachedUser(this.user);
        this.initialized = true;
      } catch (error) {
        this.clearAuth();
        this.errorMessage = getErrorMessage(error);
        throw error;
      } finally {
        this.loginPending = false;
      }
    },
    logout() {
      this.clearAuth();
      this.initialized = true;
      this.restorePending = false;
      this.loginPending = false;
      this.errorMessage = null;
    },
    setError(message: string | null) {
      this.errorMessage = message;
    },
    setToken(token: string) {
      this.token = token;
      authTokenStorage.set(token);
    },
    clearAuth(options: { clearStorage?: boolean } = {}) {
      this.token = null;
      this.user = null;
      writeCachedUser(null);

      if (options.clearStorage !== false) {
        authTokenStorage.clear();
      }
    },
  },
});
