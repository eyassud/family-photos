/** Options shared by every schema. */
export const baseSchemaOptions = {
  timestamps: true,
  // Reject unknown fields. In filters, silently dropping a misspelled field
  // would widen the query.
  strict: "throw",
  strictQuery: "throw",
  // Command buffering is off (see connect.ts), so models can't create these
  // on load. Run `npm run db:indexes` instead.
  autoCreate: false,
  autoIndex: false,
} as const;
