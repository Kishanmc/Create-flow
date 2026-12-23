import 'dotenv/config'
import { createApp } from './app.js'

const port = Number(process.env.PORT ?? 5000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port number.')
}

const app = createApp()

app.listen(port, () => {
  console.log(`CreateFlow API listening on port ${port}`)
})
