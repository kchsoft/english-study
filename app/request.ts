export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...options });
  if (response.status === 401 && path !== "/api/session") {
    location.reload();
    throw Error("다시 로그인해 주세요.");
  }
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "요청을 처리할 수 없어요.");
  return result;
}
