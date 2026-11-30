import { worksIndexPath } from "./paths";

export function WorkUnavailable() {
  return <main className="site-next sn-work-unavailable">
    <h1>找不到这个案例，或案例尚未发布。</h1>
    <a href={worksIndexPath}>返回作品索引</a>
  </main>;
}
