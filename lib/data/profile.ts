import "server-only";
import { cache } from "react";
import { connectToDatabase } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/user";
import { requireViewerId } from "./viewer";

export type Profile = { name: string; email: string };

/** The logged-in user's own profile, or null if the account is gone. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const viewerId = await requireViewerId();
  await connectToDatabase();
  const user = await UserModel.findOne({ _id: viewerId })
    .select("name email")
    .lean<Profile>();
  return user && { name: user.name, email: user.email };
});
