import { config } from "dotenv"

// Per-developer secrets such as OPENAI_API_KEY live in the git-ignored
// .env.local, which takes precedence over .env (the first file wins).
config({ path: [".env.local", ".env"], quiet: true })
