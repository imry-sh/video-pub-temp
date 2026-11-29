import { continueRender, delayRender, staticFile } from "remotion";
import list from "./fonts.json";

// גופנים מקומיים (ללא תלות ברשת בזמן רינדור)
if (typeof document !== "undefined") {
  const handle = delayRender("Loading local fonts");
  Promise.all(
    list.map((f) => {
      const face = new FontFace(f.family, `url(${staticFile(f.file)}) format('woff2')`, {
        weight: f.weight,
        style: "normal",
        unicodeRange: f.range,
      });
      document.fonts.add(face);
      return face.load();
    }),
  )
    .then(() => continueRender(handle))
    .catch((err) => {
      console.error(err);
      continueRender(handle);
    });
}

export const heebo = "Heebo";
export const frank = "Frank Ruhl Libre";
export const mono = "JetBrains Mono";
