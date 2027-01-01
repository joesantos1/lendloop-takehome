/* eslint-disable */
/**
 * Minimal placeholder so the project typechecks before a Convex deployment
 * exists. Running `npx convex dev` regenerates this folder with exact types
 * derived from convex/schema.ts and overwrites these files.
 */
export type Id<TableName extends string> = string & { __tableName?: TableName };

export type Doc<TableName extends string> = {
  _id: Id<TableName>;
  _creationTime: number;
  // Table fields are checked precisely after `npx convex dev` codegen.
  [field: string]: any;
};
