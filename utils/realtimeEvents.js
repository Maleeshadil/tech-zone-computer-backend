const clients = new Set();

export const sseHandler = (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  // Send initial connected event
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const client = res;
  clients.add(client);

  // Keep-alive heartbeat every 25s
  const heartbeat = setInterval(() => {
    try {
      client.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
};

export const broadcastRealtimeEvent = (eventName, payload = {}) => {
  const data = JSON.stringify({ ...payload, timestamp: Date.now() });
  for (const client of clients) {
    try {
      client.write(`event: ${eventName}\ndata: ${data}\n\n`);
    } catch {
      clients.delete(client);
    }
  }
};
