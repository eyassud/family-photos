import { connection } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { logError } from "@/lib/log-error";

export async function GET() {
  // Check the database on every request, never during prerendering.
  await connection();

  try {
    const { connection: database } = await connectToDatabase();
    await database.getClient().db().admin().ping();
    return Response.json({ status: "ok" });
  } catch (error) {
    logError("health", error);
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
