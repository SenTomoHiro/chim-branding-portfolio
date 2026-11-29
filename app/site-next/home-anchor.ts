export function scrollToHomeAnchor(hash: string, behavior: ScrollBehavior) {
  const target = document.getElementById(hash.slice(1));
  if (!target?.closest(".site-next")) return false;
  const spacer = target.parentElement?.closest(".pin-spacer");
  (spacer ?? target).scrollIntoView({ behavior, block: "start" });
  return true;
}
