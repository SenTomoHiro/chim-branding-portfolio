import { assetPath } from "@/lib/site-path";

export function ChimWordmark() {
  const mask = "url(" + assetPath("/chim-wordmark.svg") + ") center / contain no-repeat";
  return <span className="chim-wordmark" role="img" aria-label="CHIM 晴和"
    style={{ WebkitMask: mask, mask }} />;
}
