import gsap from "gsap";

export const heroWords = ["茶饮品牌", "餐饮品牌", "包装落地", "长期陪伴"] as const;

export function prepareTitle(root: HTMLElement) {
  const second = root.querySelector<HTMLElement>(".sn-title-second")!;
  const word = root.querySelector<HTMLElement>(".sn-title-word")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let ready = false;
  let entered = false;
  let entrance: gsap.core.Tween | undefined;
  let timer: number | undefined;

  function typeWord(index: number) {
    const letters = Array.from(heroWords[index]);
    let count = 0;
    let deleting = false;
    function step() {
      count += deleting ? -1 : 1;
      word.textContent = letters.slice(0, count).join("");
      if (count === letters.length) {
        deleting = true;
        timer = window.setTimeout(step, 1500);
      } else if (count === 0) {
        timer = window.setTimeout(() => typeWord((index + 1) % heroWords.length), 350);
      } else {
        timer = window.setTimeout(step, deleting ? 60 : 120);
      }
    }
    step();
  }

  function reset() {
    window.clearTimeout(timer);
    entrance?.progress(1).kill();
    second.removeAttribute("data-typing");
    word.textContent = heroWords[0];
  }

  function update() {
    reset();
    if (!ready || reduced.matches) return;
    if (!entered) {
      entered = true;
      entrance = gsap.fromTo(root.querySelectorAll(".sn-title-letter"), { yPercent: 105, opacity: 0 }, {
        yPercent: 0, opacity: 1, duration: .72, stagger: .025, ease: "power3.out", clearProps: "transform,opacity",
      });
    }
    second.setAttribute("data-typing", "");
    typeWord(0);
  }

  function finish() { ready = true; update(); }
  root.addEventListener("site-next:ready", finish, { once: true });
  reduced.addEventListener("change", update);
  return () => {
    root.removeEventListener("site-next:ready", finish);
    reduced.removeEventListener("change", update);
    reset();
  };
}
