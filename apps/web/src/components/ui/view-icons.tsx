import { createLucideIcon } from "lucide-react"

const tile = {
  width: 7.5,
  height: 7.5,
  rx: 1,
  fill: "currentColor",
  stroke: "none",
}

export const GridViewIcon = createLucideIcon("GridView", [
  ["rect", { ...tile, key: "top-left", x: 3, y: 3 }],
  ["rect", { ...tile, key: "top-right", x: 13.5, y: 3 }],
  ["rect", { ...tile, key: "bottom-left", x: 3, y: 13.5 }],
  ["rect", { ...tile, key: "bottom-right", x: 13.5, y: 13.5 }],
])

export const ListViewIcon = createLucideIcon("ListView", [
  [
    "path",
    {
      key: "lines",
      d: "M2 5h20M2 12h20M2 19h20",
      strokeWidth: 2.5,
      strokeLinecap: "butt",
    },
  ],
])
