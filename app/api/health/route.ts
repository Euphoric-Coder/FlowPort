import { sql } from "drizzle-orm";
import { db } from "@/lib/dbconfig";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);

    return Response.json({
      success: true,
      status: "connected",
      database: "Neon PostgreSQL",
    });
  } catch {
    return Response.json(
      {
        success: false,
        status: "disconnected",
      },
      { status: 503 }
    );
  }
}
