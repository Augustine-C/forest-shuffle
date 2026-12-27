export class ApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export async function apiRequest<T>(path: string, { expectedAccount, ...options }: RequestInit & { expectedAccount?: string } = {}): Promise<T> {
    const response = await fetch(path, {
        ...options,
        credentials: 'same-origin',
        headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...(expectedAccount ? { 'X-Expected-Account': expectedAccount } : {}),
            ...options.headers
        }
    });
    if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        if (expectedAccount && response.status === 409 && body.error === 'Session changed') {
            window.dispatchEvent(new CustomEvent('session-changed', { detail: expectedAccount }));
        }
        throw new ApiError(response.status, body.error || `Request failed (${response.status})`);
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
}

const accountMessages: Record<string, string> = {
  'Username is already registered': '用户名已被注册，请换一个或直接登录。',
  'Invalid username or password': '用户名或密码有误，请重试。',
  'Current password is incorrect': '当前密码有误，请重新输入。',
  'Display name must be 1-32 characters': '显示名需要 1 至 32 个字符，不能全是空格。',
  'Password must be 8-128 characters': '请输入 8 至 128 位密码。',
  'Not signed in': '登录已过期，请重新登录。',
  'Username must be 3-32 letters, numbers, dots, underscores, or hyphens': '用户名可使用 3–32 位英文字母、数字或 . _ -。',
};

export function accountMessage(message: string, zh: boolean) {
  if (Object.hasOwn(accountMessages, message)) return zh ? accountMessages[message] : message;
  if (/failed to fetch|load failed|network|timeout|timed out/i.test(message)) {
    return zh ? '暂时无法连接服务器，请检查网络后重试。' : 'Cannot reach the server. Check your connection and retry.';
  }
  return zh ? '请求未完成，请稍后重试。' : 'Request failed. Please try again.';
}
