export function postSharePalette(isDarkMode: boolean) {
  return isDarkMode ? {
    background: "#081920",
    scanline: "rgba(207,239,236,0.08)",
    card: "#132B34",
    panel: "#10252D",
    text: "#E6F7F5",
    muted: "#B4CDD0",
    accent: "#66DCD4",
    border: "#385B64",
  } : {
    background: "#DDF4F1",
    scanline: "rgba(9,66,72,0.07)",
    card: "#FBFFFE",
    panel: "#EBF7F6",
    text: "#10252B",
    muted: "#4D646A",
    accent: "#087674",
    border: "#BDDAD7",
  };
}
