export type RetryOptions = RequestInit & {
  retries?: number;
  backoffMs?: number;
};

function wait(ms: number, signal?: AbortSignal) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(resolve, ms);

    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

function shouldRetry(status: number) {
  return status === 429 || status >= 500;
}

export async function fetchJson<T>(
  url: string,
  options: RetryOptions = {},
): Promise<T> {
  const { retries = 2, backoffMs = 250, ...request } = options;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const response = await fetch(url, request).catch((error) => {
      if (options.signal?.aborted || attempt === retries) {
        throw error;
      }

      return null;
    });

    if (response) {
      if (response.ok) {
        return response.json() as Promise<T>;
      }

      if (!shouldRetry(response.status) || attempt === retries) {
        throw new Error("Request failed: " + response.status);
      }
    }

    await wait(backoffMs * 2 ** attempt, options.signal ?? undefined);
  }

  throw new Error("Retry limit reached");
}
