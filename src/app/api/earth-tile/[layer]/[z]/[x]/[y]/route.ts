import { NextResponse } from "next/server";

const NASA_BASE = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";

const ALLOWED_LAYERS: Record<string, { ext: string; contentType: string }> = {
  BlueMarble_NextGeneration: { ext: "jpeg", contentType: "image/jpeg" },
  VIIRS_Black_Marble: { ext: "png", contentType: "image/png" },
};

export async function GET(
  _req: Request,
  context: {
    params: Promise<{ layer: string; z: string; x: string; y: string }>;
  }
) {
  const { layer, z, x, y } = await context.params;
  const spec = ALLOWED_LAYERS[layer];
  if (!spec) {
    return NextResponse.json({ error: "Invalid layer" }, { status: 400 });
  }

  const zi = Number.parseInt(z, 10);
  const xi = Number.parseInt(x, 10);
  const yi = Number.parseInt(y, 10);
  const maxCoord = 1 << zi;

  if (
    !Number.isInteger(zi) ||
    !Number.isInteger(xi) ||
    !Number.isInteger(yi) ||
    zi < 0 ||
    zi > 8 ||
    xi < 0 ||
    yi < 0 ||
    xi >= maxCoord ||
    yi >= maxCoord
  ) {
    return NextResponse.json({ error: "Invalid tile coords" }, { status: 400 });
  }

  const upstreamUrl = `${NASA_BASE}/${layer}/default/GoogleMapsCompatible_Level8/${zi}/${yi}/${xi}.${spec.ext}`;

  try {
    const res = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: "Upstream tile error" },
        { status: res.status }
      );
    }

    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": spec.contentType,
        "Cache-Control":
          "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=604800",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Upstream tile timeout" },
      { status: 504 }
    );
  }
}
