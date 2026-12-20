"use client";

import { useEffect } from "react";

const files: Array<[string, boolean]> = [
  ["/assets/backgrounds/backgrounds.js", false],
  ["/assets/system.js", true],
  ["/assets/motion/motion.js", true],
  ["/assets/layout/layout.js", true],
];

export default function KitScripts() {
  useEffect(() => {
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
