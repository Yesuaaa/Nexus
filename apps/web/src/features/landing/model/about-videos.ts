export const aboutVideos = {
  showreel: {
    title: "Expand with the Experts",
    embedUrl: "https://www.youtube-nocookie.com/embed/My9sPOb0tHo",
    watchUrl: "https://www.youtube.com/watch?v=My9sPOb0tHo",
  },
  ceremony: {
    title: "Golden Globe Awards 2022",
    embedUrl: "https://www.youtube-nocookie.com/embed/m32W6F7u6Mw",
    watchUrl: "https://www.youtube.com/watch?v=m32W6F7u6Mw",
  },
} as const

export type AboutVideo = (typeof aboutVideos)[keyof typeof aboutVideos]
