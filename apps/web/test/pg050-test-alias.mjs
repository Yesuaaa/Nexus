import { registerHooks } from "node:module"

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/format") {
      return nextResolve(
        new URL("../src/lib/format.ts", import.meta.url).href,
        context,
      )
    }
    return nextResolve(specifier, context)
  },
})
