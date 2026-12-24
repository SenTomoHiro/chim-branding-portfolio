export const repositoryApi = "https://api.github.com/repos/SenTomoHiro/chim-branding-portfolio";
export const adminBranch = process.env.NEXT_PUBLIC_ADMIN_BRANCH || "main";

export function base64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}
