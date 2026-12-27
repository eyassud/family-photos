import "next-auth/jwt";

declare module "next-auth/jwt" {
  interface JWT {
    /** Random session token. Only its hash is stored in MongoDB. */
    sid?: string;
  }
}
