// Runs inside the print browser after fonts and images have loaded.
export function prepareLongPages() {
  const maxHeightPx = 14400 * 96 / 72;
  const measure = el => Math.ceil(Math.max(el.scrollHeight, el.getBoundingClientRect().height) + 2);
  const root = document.querySelector("[data-pdf-ready='true']");
  const cases = [...root.querySelectorAll(".pdfLongCase, .pdfPortfolioLongCase")];
  if (!cases.length) throw new Error("没有可打印的案例");
  const front = [...root.querySelectorAll(".pdfPortfolioFrontPage")];
  const pages = [];
  const starts = [];
  let split = false;
  for (const article of cases) {
    starts.push(front.length + pages.length + 1);
    if (measure(article) <= maxHeightPx) {
      pages.push(article);
      continue;
    }

    const body = article.querySelector(".pdfLongContent, .pdfPortfolioLongBody");
    const footer = article.querySelector(".pdfCaseContentFooter");
    const chapters = [...(body?.children || [])];
    if (!chapters.length || !footer) throw new Error("案例长页超限，找不到可拆分的章节");
    // Reuse complete chapter nodes so image positions, headings and reading order survive.
    body.replaceChildren();
    let part = article;
    let content = body;
    if (measure(part) > maxHeightPx) throw new Error("案例页首已超过 14400 pt");
    for (const chapter of chapters) {
      content.append(chapter);
      if (measure(part) <= maxHeightPx) continue;
      chapter.remove();
      const next = article.cloneNode(false);
      content = body.cloneNode(false);
      next.append(content, footer.cloneNode(true));
      part.after(next);
      pages.push(part);
      part = next;
      content.append(chapter);
      if (measure(part) > maxHeightPx) {
        const label = chapter.querySelector("h2")?.textContent || chapter.dataset.pdfChapterGroup || "";
        throw new Error("单个章节超过 14400 pt，请增加章节分界：" + label);
      }
    }
    pages.push(part);
    split = true;
  }
  const total = front.length + pages.length;
  const pad = value => String(value).padStart(2, "0");
  if (split) {
    front.forEach((el,i) => {
      const number = el.querySelector(".pdfFooter span:last-child");
      if (number) number.textContent = pad(i + 1) + " / " + pad(total);
    });
    root.querySelectorAll(".pdfDirectory li b").forEach((el,i) => { el.textContent = pad(starts[i]); });
    pages.forEach((el,i) => {
      if (el.matches(".pdfPortfolioLongCase")) el.querySelector(".pdfCaseContentFooter span:last-child").textContent = pad(front.length + i + 1) + " / " + pad(total);
    });
  }
  const rules = front.length ? ["@page portfolioFront { size:A4 portrait; margin:0; }", ".pdfPortfolioFrontPage { page:portfolioFront; }"] : [];
  const heights = pages.map((el,i) => {
    const height = measure(el);
    if (height > maxHeightPx) throw new Error("打印前复核失败：页高超过 14400 pt");
    el.dataset.longPage = String(i);
    const name = "longCase" + i;
    rules.push("@page " + name + " { size:210mm " + (height * 25.4 / 96).toFixed(3) + "mm; margin:0; }",
      '[data-long-page="' + i + '"] { page:' + name + '; }');
    return height * 72 / 96;
  });
  const style = document.createElement("style");
  style.textContent = rules.join("\n");
  document.head.append(style);
  return heights;
}
