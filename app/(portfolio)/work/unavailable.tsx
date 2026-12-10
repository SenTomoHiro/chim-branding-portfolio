import { worksIndexPath } from "./paths";

export function WorkUnavailable() {
  return <main id="main-content" className="ed-wrap ed-page-heading">
    <h1>找不到这个案例，或案例尚未发布。</h1>
    <a className="ed-link" href={worksIndexPath}>返回作品索引</a>
  </main>;
}
