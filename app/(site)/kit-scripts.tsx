"use client";

import { useEffect } from "react";

const files: Array<[string, boolean]> = [
  ["/assets/backgrounds/backgrounds.js", false],
  ["/assets/system.js", true],
  ["/assets/motion/motion.js", true],
  ["/assets/layout/layout.js", true],
];

function watchFooterBar() {
  const bar = document.querySelector("body > nav.actionbar");
  const footer = document.querySelector("footer.closing");
  if (!bar || !footer || !("IntersectionObserver" in window)) return;
  let footerOn = false;
  const hide = () => {
    if (!footerOn) return;
    if (bar.getAttribute("data-bar") !== "hidden") {
      bar.setAttribute("data-bar", "hidden");
      (bar as HTMLElement).inert = true;
    }
  };
  new IntersectionObserver((entries) => {
    footerOn = entries.some((e) => e.isIntersecting);
    hide();
  }).observe(footer);
  new MutationObserver(hide).observe(bar, { attributes: true, attributeFilter: ["data-bar"] });
}

export default function KitScripts() {
  useEffect(() => {
    watchFooterBar();
    const timer = setTimeout(() => {
      for (const [src, module] of files) {
        const script = document.createElement("script");
        script.src = src;
        script.async = false;
        if (module) script.type = "module";
        document.body.appendChild(script);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
