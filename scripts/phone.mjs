import { networkInterfaces } from 'node:os'
import { preview } from 'vite'

// Only serve the production bundle, on the private network chosen for the phone.
const addresses = Object.entries(networkInterfaces())
  .filter(([name]) => !/^(lo|utun|docker|veth|bridge|tun|tailscale)/i.test(name))
  .flatMap(([, list]) => list ?? [])
  .filter(
    (item) =>
      item.family === 'IPv4' &&
      !item.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address),
  )
  .map((item) => item.address)
const host = process.env.PHONE_HOST ?? addresses[0]
if (!host || !addresses.includes(host)) {
  console.error('请连接 Wi-Fi 或有线局域网，再运行 npm run phone。')
  process.exit(1)
}
const server = await preview({ preview: { host, port: 4173, strictPort: true, cors: false } })
console.log('手机连上同一局域网后打开 http://' + host + ':4173/ ，按 Ctrl+C 停止。')
server.printUrls()
