import mongoose from "mongoose";
import { FamilyModel } from "../lib/db/models/family";
import { LoginAttemptModel } from "../lib/db/models/login-attempt";
import { PhotoModel } from "../lib/db/models/photo";
import { SessionModel } from "../lib/db/models/session";
import { UserModel } from "../lib/db/models/user";

/** Creates any missing collections and indexes. Never drops existing ones. */
async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. See .env.example.");
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    for (const model of [
      UserModel,
      SessionModel,
      LoginAttemptModel,
      FamilyModel,
      PhotoModel,
    ]) {
      await model.createIndexes();
      console.log(`${model.modelName}: indexes ready`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
