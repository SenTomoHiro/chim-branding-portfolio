"use client";

import { ChimWordmark } from "@/components/chim-wordmark";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { assetPath } from "@/lib/site-path";
import { contentMediaUrl } from "@/lib/runtime-content";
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
  const search = useSearchParams();
  const desk = useRef<DeskHandle | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const credential = useRef("");
  const [secure, setSecure] = useState<boolean>();
  const [session, setSession] = useState<Connected>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setSecure(window.isSecureContext);
  }, []);
  useEffect(() => {
    if (!session || !root.current) return;
    const handle = mountDesk(root.current, session.platform);
    desk.current = handle;
    return () => {
      handle.dispose();
      desk.current = null;
    };
  }, [session]);

  function leave() {
    if (desk.current?.submitting()) {
      window.alert("请等待本次提交完成。");
      return false;
    }
    return !desk.current?.dirty() || window.confirm("还有修改未确认保存，离开可能丢失。仍要继续吗？");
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
    setSession(undefined);
  }

  if (!session)
    return (
      <main className="chim-gateway">
        <section className="chim-login">
          <div className="chim-brand"><ChimWordmark /></div>
          <h1>案例管理后台</h1>
          {secure === false ? (
            <a className="chim-action" href={pages}>
              前往 HTTPS 安全登录页
            </a>
          ) : (
            <form className="chim-input" onSubmit={login} autoComplete="off">
              <label htmlFor="chim-access">GitHub Token</label>
              <input
                id="chim-access"
                aria-label="GitHub Token"
                placeholder="输入访问令牌"
                type="password"
                disabled={!secure || pending}
                autoComplete="off"
                spellCheck={false}
                required
              />
              <button disabled={!secure || pending} type="submit">
                {pending ? "登录中…" : "登录"}
              </button>
              {error && (
                <p className="chim-error" role="alert">
                  {error}
                  {error.includes("已过期") && (
                    <>
                      {" "}
                      如需更换，请让仓库所有者
                      <a
                        href="https://github.com/settings/personal-access-tokens/new?name=CHIM+Portfolio&target_name=SenTomoHiro&contents=write"
                        target="_blank"
                        rel="noreferrer"
                      >
                        创建新 Token
                      </a>
                      ，选择 chim-branding-portfolio 和 chim-portfolio-drafts，授予 Contents 读写权限。
                    </>
                  )}
                </p>
              )}
            </form>
          )}
        </section>
      </main>
    );

  return (
    <main className="chim-portal">
      <nav aria-label="后台导航">
        <strong><ChimWordmark /></strong>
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
      <div id="chim-desk" ref={root} inert={pending} />
    </main>
  );
}
