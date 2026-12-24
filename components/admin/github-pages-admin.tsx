"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { assetPath } from "@/lib/site-path";
import { contentMediaUrl } from "@/lib/runtime-content";
import { TimelineAdmin } from "./timeline-admin";
import { TimelineRepository } from "./timeline-repository";
import { connectDesk, type Connected } from "./desk/session.js";
import { mountDesk, type DeskHandle } from "./desk/desk.js";
import "./desk/desk.css";
import "./desk/gateway.css";

const pages = "https://sentomohiro.github.io/chim-branding-portfolio/admin/";
const originalMedia = "https://raw.githubusercontent.com/SenTomoHiro/chim-branding-portfolio/main/public";

function previewMedia(src: string) {
  const url = contentMediaUrl(src);
  return url === assetPath(src) ? originalMedia + src : url;
}

export function GitHubAdmin() {
  const path = usePathname();
  const search = useSearchParams();
  const desk = useRef<DeskHandle | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const credential = useRef("");
  const [secure, setSecure] = useState<boolean>();
  const [session, setSession] = useState<Connected>();
  const [timeline, setTimeline] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setSecure(window.isSecureContext);
  }, []);
  useEffect(() => {
    if (!session || !root.current || timeline) return;
    const handle = mountDesk(root.current, session.platform);
    desk.current = handle;
    return () => {
      handle.dispose();
      desk.current = null;
    };
  }, [session, timeline]);

  function leave() {
    if (desk.current?.submitting()) {
      window.alert("请等待本次提交完成。");
      return false;
    }
    return !desk.current?.dirty() || window.confirm("本页有未同步的修改。离开将丢失这些修改，仍要继续吗？");
  }

  async function connect(auth: string, first = false) {
    if (pending || !secure || (!first && !leave())) return;
    setPending(true);
    setError("");
    try {
      const data = await connectDesk(auth, {
        asset: assetPath,
        media: previewMedia,
        reload: () => void connect(auth),
        edit: first ? search.get("id") || undefined : undefined,
        newCase: first && search.get("new") === "1",
      });
      credential.current = auth;
      setSession(data);
      setTimeline(first && data.canPublish && /\/timeline\/?$/.test(path));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "读取失败，请检查网络和仓库权限。");
    } finally {
      setPending(false);
    }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const field = form.querySelector("input")!;
    const value = field.value.trim();
    field.value = "";
    void connect(value, true);
  }
  function logout() {
    if (!leave()) return;
    credential.current = "";
    setError("");
    setTimeline(false);
    setSession(undefined);
  }

  if (!session)
    return (
      <main className="chim-gateway">
        <section className="chim-login">
          <div className="chim-brand">
            CHIM 晴和 <span>作品管理</span>
          </div>
          <h1>案例管理后台</h1>
          {secure === false ? (
            <a className="chim-action" href={pages}>
              前往 HTTPS 安全登录页
            </a>
          ) : (
            <>
              <p>每位成员使用自己的 GitHub 账号。接受团队草稿库邀请后即可编辑，发布网站还需网站仓库写入权限。</p>
              <div className="chim-option">
                <h2>团队启动器</h2>
                <p>适合经常维护案例的成员。每台电脑单独登录，无需传递 Token。</p>
                <a className="chim-action" href={assetPath("/CHIM-team.mjs")} download="CHIM-team.mjs">
                  下载团队启动器
                </a>
                <details>
                  <summary>首次使用 · macOS / Windows</summary>
                  <ol>
                    <li>
                      安装{" "}
                      <a href="https://nodejs.org/" target="_blank" rel="noreferrer">
                        Node.js
                      </a>
                      （22 或 24）和{" "}
                      <a href="https://cli.github.com/" target="_blank" rel="noreferrer">
                        GitHub CLI
                      </a>
                      。
                    </li>
                    <li>
                      在终端运行 <code>gh auth login -h github.com</code>，选择浏览器登录自己的账号。
                    </li>
                    <li>
                      在下载目录运行 <code>node CHIM-team.mjs</code>。以后只需这一步。使用期间保持终端打开，按 Ctrl+C
                      关闭。
                    </li>
                  </ol>
                </details>
              </div>
              <form onSubmit={login} className="chim-option" autoComplete="off">
                <h2>网页登录</h2>
                <p>需授权团队草稿库的 Contents 读写权限。发布者还需授权网站仓库。</p>
                <label htmlFor="chim-access">GitHub Token</label>
                <div className="chim-input">
                  <input
                    id="chim-access"
                    placeholder="输入本人的访问令牌"
                    type="password"
                    disabled={!secure || pending}
                    autoComplete="off"
                    spellCheck={false}
                    required
                  />
                  <button disabled={!secure || pending} type="submit">
                    {pending ? "连接中…" : "连接后台"}
                  </button>
                </div>
                {error && (
                  <p className="chim-error" role="alert">
                    {error}
                  </p>
                )}
                <p>
                  仅在本页使用，退出后清除。
                  <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
                    创建或更换 Token ↗
                  </a>
                </p>
                <details>
                  <summary>如何选择仓库权限</summary>
                  <p>
                    仓库所有者可为 chim-portfolio-drafts 和 chim-branding-portfolio 创建细粒度令牌，授权 Contents
                    读写。成员若无法选择这两个仓库，请使用团队启动器。
                  </p>
                </details>
              </form>
            </>
          )}
        </section>
      </main>
    );

  return (
    <main className="chim-portal">
      <nav aria-label="后台导航">
        <strong>CHIM 晴和</strong>
        {session.canPublish && (
          <button
            disabled={pending}
            onClick={() => {
              if (timeline) void connect(credential.current);
              else if (leave()) setTimeline(true);
            }}
          >
            {timeline ? "返回案例库" : "时间轴"}
          </button>
        )}
        <button disabled={pending} onClick={() => void connect(credential.current)}>
          {pending ? "读取中…" : "读取最新版本"}
        </button>
        <button disabled={pending} onClick={logout}>
          退出
        </button>
      </nav>
      {error && (
        <p className="chim-error" role="alert">
          {error}
        </p>
      )}
      {timeline ? (
        <TimelineRepository token={credential.current} cases={session.content.cases}>
          {(initial, save) => <TimelineAdmin initial={initial} cases={session.content.cases} save={save} />}
        </TimelineRepository>
      ) : (
        <div id="chim-desk" ref={root} inert={pending} />
      )}
    </main>
  );
}
