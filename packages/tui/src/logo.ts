// Block glyphs: "_" = shaded cell, "^" = shaded upper half, "~" = shadow lower edge (see component/logo.tsx).
const glyphs: Record<string, string[]> = {
  s: ["    ", "█▀▀▀", "▀▀▀█", "▀▀▀▀"],
  t: [" ▄  ", "▀█▀▀", " █__", " ▀▀▀"],
  a: ["    ", "▀▀▀█", "█▀▀█", "▀▀▀▀"],
  c: ["    ", "█▀▀▀", "█___", "▀▀▀▀"],
  k: ["▄   ", "█_▄▀", "█▀▄_", "▀~~▀"],
  o: ["    ", "█▀▀█", "█__█", "▀▀▀▀"],
  n: ["    ", "█▀▀▄", "█__█", "▀~~▀"],
}

const word = (text: string) => [0, 1, 2, 3].map((row) => Array.from(text, (ch) => glyphs[ch][row]).join(" "))

export const logo = {
  left: word("stack"),
  right: word("on"),
}

export const go = {
  left: ["    ", "█▀▀▀", "█_^█", "▀▀▀▀"],
  right: ["    ", "█▀▀█", "█__█", "▀▀▀▀"],
}
