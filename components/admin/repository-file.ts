export const repositoryApi = "https://api.github.com/repos/SenTomoHiro/chim-branding-portfolio";
export const adminBranch = process.env.NEXT_PUBLIC_ADMIN_BRANCH || "main";

export function base64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

export async function writeRepositoryFile(options: {
  path: string; branch: string; bytes: Uint8Array; message: string; headers: HeadersInit; sha?: string;
}) {
  const { path, branch, bytes, message, headers, sha } = options;
  const response = await fetch(repositoryApi + "/contents/" + path.split("/").map(encodeURIComponent).join("/"), {
    method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ branch, message, content: base64(bytes), ...(sha ? { sha } : {}) }),
  });
  const body = await response.json();
  if (!response.ok) {
    if (response.status === 409 || response.status === 422 && /sha|already exists/i.test(body.message || "")) {
      throw new Error("内容已发生变化，未覆盖。请重新连接后再保存。");
    }
    throw new Error("提交失败（HTTP " + response.status + "）：" + (body.message || response.statusText));
  }
  return {
    sha: body.content.sha as string,
    committedAt: body.commit?.committer?.date as string | undefined,
  };
}
