// Cloud background definition (1.21.0 prototype). Drops into BGS in src/backgrounds.ts; the GLSL lives in cloud-bg.glsl and is
// spliced into bg.frag.glsl by the integration patch. Original code, inspired by lovisdotio/cloud-lab (no licence on that repo).
import type { BgDef } from "./backgrounds";

export const CLOUD_BG: BgDef = {
  id: "clouds", name: "Clouds", dark: false,
  line: "Soft sunlit cumulus drifting across the sky, parting around the head.",
  react: "Clouds build and billow with her voice.",
  sw: "radial-gradient(ellipse at 30% 62%,#fff 0 22%,transparent 24%),radial-gradient(ellipse at 62% 52%,#fff 0 24%,transparent 26%),radial-gradient(ellipse at 78% 70%,#f2f6ff 0 17%,transparent 19%),linear-gradient(180deg,#3d7fdc 0%,#a9cdf5 100%)",
  ctl: [
    { k: "light", l: "Light", t: "choice", o: ["Alpine", "Silver", "Gold", "Dawn"], def: 0,
      chips: ["linear-gradient(135deg,#2a66cc,#bcd8f7)", "linear-gradient(135deg,#667a99,#d3d8e0)", "linear-gradient(135deg,#425aa8,#ffb86b)", "linear-gradient(135deg,#576bb8,#ffb8bd)"] },
    { k: "cover", l: "Cover", t: "range", min: 0.2, max: 1, step: 0.05, def: 0.6 },
    { k: "billow", l: "Billow", t: "range", min: 0, max: 1.5, step: 0.05, def: 0.7 },
    { k: "speed", l: "Speed", t: "range", min: 0.2, max: 2.5, step: 0.05, def: 1 },
    { k: "react", l: "Voice", t: "range", min: 0, max: 2, step: 0.05, def: 1 },
  ],
};
