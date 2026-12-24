import { connectDesk } from "../../components/admin/desk/session.js";
import { mountDesk } from "../../components/admin/desk/desk.js";
import thumbnails from "preview-map";

const site = "https://sentomohiro.github.io/chim-branding-portfolio";
const asset = (src) => site + src;
const media = (src) =>
  thumbnails[src]
    ? asset(thumbnails[src])
    : "https://raw.githubusercontent.com/SenTomoHiro/chim-branding-portfolio/main/public" + src;
const root = document.querySelector("#chim-desk");
const refresh = document.querySelector("nav button");
const status = document.querySelector("#feedback");
let desk;

async function load() {
  if (
    refresh.disabled ||
    desk?.submitting() ||
    (desk?.dirty() && !confirm("重新读取会丢失当前页未同步的修改，仍要继续吗？"))
  )
    return;
  refresh.disabled = true;
  root.inert = true;
  status.textContent = "正在用本机 GitHub 账号读取案例和私有团队草稿…";
  try {
    const { platform } = await connectDesk("", { asset, media, reload: load });
    desk?.dispose();
    desk = mountDesk(root, platform);
    status.textContent = "";
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "读取失败，请检查 GitHub 登录后重试。";
  } finally {
    root.inert = false;
    refresh.disabled = false;
  }
}
// Never download or run code in this check. Drafts and identity stay on the bridge.
async function checkVersion() {
  try {
    const response = await fetch(asset("/admin-version.json"), {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return;
    const version = (await response.json()).launcher;
    if (version && version !== CHIM_LAUNCHER_VERSION) document.querySelector("#upgrade").hidden = false;
  } catch {
    // A CDN outage must not prevent GitHub collaboration.
  }
}
void checkVersion();
refresh.onclick = load;
void load();
