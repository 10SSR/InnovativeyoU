export function isWebSerialSupported(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

export async function connectSerialMonitor(
  baudRate: number,
  onLine: (line: string) => void
): Promise<{ disconnect: () => Promise<void>; send: (text: string) => Promise<void> }> {
  if (!isWebSerialSupported()) {
    throw new Error("Web Serial is not supported in this browser. Use Chrome or Edge, or download the build artifact.");
  }

  const nav = navigator as unknown as {
    serial: {
      requestPort: () => Promise<{
        open: (opts: { baudRate: number }) => Promise<void>;
        close: () => Promise<void>;
        readable: ReadableStream<Uint8Array> | null;
        writable: WritableStream<Uint8Array> | null;
      }>;
    };
  };

  const port = await nav.serial.requestPort();
  await port.open({ baudRate });

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let reading = true;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

  if (port.readable) {
    reader = port.readable.getReader();
    (async () => {
      try {
        while (reading && reader) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) onLine(decoder.decode(value, { stream: true }));
        }
      } catch {
        // Port closed
      }
    })();
  }

  return {
    send: async (text: string) => {
      if (!port.writable) return;
      const writer = port.writable.getWriter();
      try {
        await writer.write(encoder.encode(text));
      } finally {
        writer.releaseLock();
      }
    },
    disconnect: async () => {
      reading = false;
      try {
        await reader?.cancel();
      } catch {
        // ignore
      }
      await port.close().catch(() => {});
    },
  };
}
