// Vercel serverless entry point. vercel.json rewrites every /api/* request here.
import { createApp } from '../server/app.js'

const app = createApp()
const handler = (request: Request) => app.fetch(request)

export const GET = handler
export const POST = handler
export const PUT = handler
export const PATCH = handler
export const DELETE = handler
export const OPTIONS = handler
