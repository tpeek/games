// A tiny MQTT broker inside the test, so online checks never leave this computer.
const chars = (b, i) => [b.subarray(i + 2, i + 2 + b.readUInt16BE(i)).toString(), i + 2 + b.readUInt16BE(i)]

export function broker() {
  const readers = new Map()
  return {
    // Give it one packet and a way to reply to whoever sent it.
    take(data, reply) {
      const b = Buffer.from(data)
      let i = 1
      while (b[i] & 128) i++
      i++
      if (b[0] === 16) reply(Buffer.from([32, 2, 0, 0]))
      if (b[0] === 130) {
        readers.set(chars(b, i + 2)[0], reply)
        reply(Buffer.from([144, 3, 0, 1, 0]))
      }
      if (b[0] === 48) readers.get(chars(b, i)[0])?.(b)
      if (b[0] === 192) reply(Buffer.from([208, 0]))
    }
  }
}

// Point every broker address in a browser context at the stand-in.
export async function stayHome(context, hub = broker()) {
  await context.routeWebSocket(/\/mqtt$/, ws => ws.onMessage(data => hub.take(data, reply => ws.send(reply))))
  return hub
}
