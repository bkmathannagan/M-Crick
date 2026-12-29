import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Streams the standalone M-Crick Android APK using chunked transfer encoding
 * (omitting Content-Length) so Cloud Run streams files >32 MB without HTTP 500.
 */
export async function GET() {
  const candidates = [
    path.join(process.cwd(), "public", "downloads", "M-Crick-v0.1.0.apk"),
    path.join(process.cwd(), "apps", "web", "public", "downloads", "M-Crick-v0.1.0.apk"),
  ];
  const apkPath = candidates.find((p) => fs.existsSync(p));

  if (!apkPath) {
    return new Response("APK build not found on server.", { status: 404 });
  }

  const nodeStream = fs.createReadStream(apkPath, { highWaterMark: 256 * 1024 });
  const webStream = new ReadableStream({
    start(controller) {
      nodeStream.on("data", (chunk) => {
        controller.enqueue(
          typeof chunk === "string" ? Buffer.from(chunk) : new Uint8Array(chunk)
        );
      });
      nodeStream.on("end", () => controller.close());
      nodeStream.on("error", (err) => controller.error(err));
    },
    cancel() {
      nodeStream.destroy();
    },
  });

  return new Response(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="M-Crick-v0.1.0.apk"',
      "Cache-Control": "no-store",
    },
  });
}
